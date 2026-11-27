import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { BookOpen, Eye, EyeOff, Plus, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { BookRecord, ShelfItemDoc } from '../types/wtmp';
import { getBookById } from '../data/catalog';

interface ObsidianBookshelf3DProps {
  shelfItems: ShelfItemDoc[];
  onOpenReader: (item: ShelfItemDoc) => void;
  onInspectBook: (book: BookRecord) => void;
  onOpenImportLibrary: () => void;
  onExitVault: () => void;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

function createProceduralCoverTexture(
  title: string,
  author: string,
  genre: string,
  bgHex: string,
  accentHex: string,
  isPreOwned: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 768);
  grad.addColorStop(0, bgHex);
  grad.addColorStop(1, '#100E0C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 768);

  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 768; y += 6) {
    ctx.fillRect(0, y, 512, 1);
  }

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(32, 32, 448, 704);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(46, 46, 420, 676);

  ctx.fillStyle = accentHex;
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(genre.toUpperCase(), 256, 108);

  if (isPreOwned) {
    ctx.fillStyle = 'rgba(197, 155, 39, 0.22)';
    ctx.fillRect(156, 128, 200, 34);
    ctx.strokeStyle = '#C59B27';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(156, 128, 200, 34);
    ctx.fillStyle = '#F5DC93';
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PRE-OWNED', 256, 151);
  }

  ctx.fillStyle = '#FAF6EE';
  ctx.font = '700 42px "Playfair Display", Georgia, serif';
  const words = title.split(' ');
  const lines: string[] = [];
  let currentLine = '';
  for (const word of words) {
    const test = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(test).width > 360) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = test;
    }
  }
  if (currentLine) lines.push(currentLine);

  const startY = 315 - Math.min(lines.length, 5) * 26;
  lines.slice(0, 5).forEach((line, idx) => {
    ctx.fillText(line, 256, startY + idx * 54);
  });

  ctx.fillStyle = 'rgba(250, 246, 238, 0.85)';
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(author.slice(0, 34), 256, 650);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProceduralSpineTexture(
  title: string,
  author: string,
  bgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 768);

  ctx.fillStyle = accentHex;
  ctx.fillRect(10, 44, 108, 6);
  ctx.fillRect(10, 62, 108, 2);
  ctx.fillRect(10, 706, 108, 2);
  ctx.fillRect(10, 718, 108, 6);

  ctx.save();
  ctx.translate(64, 384);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#FAF6EE';
  ctx.font = '700 28px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.slice(0, 28), 0, -10);

  ctx.fillStyle = accentHex;
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(author.slice(0, 22), 0, 22);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function resolveProxyCoverUrl(coverUrl?: string): string | null {
  if (!coverUrl) return null;
  const idMatch = coverUrl.match(/\/b\/id\/(\d+)-/);
  if (idMatch?.[1]) return `/api/cover-proxy?id=${idMatch[1]}`;
  if (
    coverUrl.startsWith('https://books.google.com') ||
    coverUrl.startsWith('https://books.googleusercontent.com') ||
    coverUrl.startsWith('https://covers.openlibrary.org')
  ) {
    return `/api/cover-proxy?url=${encodeURIComponent(coverUrl)}`;
  }
  return null;
}

const CelestialDustField: React.FC = () => {
  const pointsRef = useRef<THREE.Points | null>(null);

  const geometry = useMemo(() => {
    const starCount = 320;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      // Deterministic pseudo-random orbital cloud
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 19341.123;
      const s3 = Math.sin(i * 45.164) * 84321.987;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);
      pos[i * 3] = (r1 - 0.5) * 36;
      pos[i * 3 + 1] = (r2 - 0.5) * 22;
      pos[i * 3 + 2] = (r3 - 0.5) * 24 - 4;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y = clock.getElapsedTime() * 0.014;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial color="#e6c87a" size={0.06} transparent opacity={0.62} />
    </points>
  );
};

interface FloatingShelfProps {
  y: number;
  width: number;
}

const FloatingShelfUnit: React.FC<FloatingShelfProps> = ({ y, width }) => {
  return (
    <group position={[0, y, 0]}>
      {/* Main obsidian hardwood slab */}
      <mesh receiveShadow={!isSoftwareGl}>
        <boxGeometry args={[width, 0.14, 1.85]} />
        <meshStandardMaterial color="#161412" roughness={0.35} metalness={0.25} />
      </mesh>
      {/* Brushed gold front inlay trim */}
      <mesh position={[0, 0.045, 0.92]}>
        <boxGeometry args={[width + 0.04, 0.045, 0.05]} />
        <meshPhysicalMaterial color="#c59b27" roughness={0.2} metalness={0.94} />
      </mesh>
      {/* Left architectural bracket */}
      <mesh position={[-width / 2 + 0.6, -0.22, -0.1]}>
        <boxGeometry args={[0.14, 0.35, 1.4]} />
        <meshPhysicalMaterial color="#c59b27" roughness={0.22} metalness={0.92} />
      </mesh>
      {/* Right architectural bracket */}
      <mesh position={[width / 2 - 0.6, -0.22, -0.1]}>
        <boxGeometry args={[0.14, 0.35, 1.4]} />
        <meshPhysicalMaterial color="#c59b27" roughness={0.22} metalness={0.92} />
      </mesh>
    </group>
  );
};

interface Book3DProps {
  item: ShelfItemDoc;
  index: number;
  basePos: [number, number, number];
  baseRotY: number;
  isSelected: boolean;
  onSelect: (item: ShelfItemDoc) => void;
  onHoverChange: (title: string | null) => void;
}

const Book3D: React.FC<Book3DProps> = ({
  item,
  index,
  basePos,
  baseRotY,
  isSelected,
  onSelect,
  onHoverChange,
}) => {
  const { gl } = useThree();
  const groupRef = useRef<THREE.Group | null>(null);
  const [hovered, setHovered] = useState(false);
  const animRef = useRef({ hoverOffset: 0, pullAmount: 0 });

  const catalogMatch = getBookById(item.bookId);
  const bgHex = catalogMatch?.spineColor || '#263B32';
  const accentHex = catalogMatch?.accentColor || '#C59B27';
  const isWishlist = item.status === 'wishlist';
  const isPreOwned = Boolean(
    item.isPreOwned ||
      item.status === 'owned_physical' ||
      item.status === 'completed' ||
      item.status === 'currently_reading',
  );

  const proceduralTextures = useMemo(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    const coverTex = createProceduralCoverTexture(
      item.title,
      item.author,
      item.genre,
      bgHex,
      accentHex,
      isPreOwned,
    );
    const spineTex = createProceduralSpineTexture(item.title, item.author, bgHex, accentHex);
    coverTex.anisotropy = maxAniso;
    spineTex.anisotropy = maxAniso;
    return { coverTex, spineTex };
  }, [gl, item.title, item.author, item.genre, bgHex, accentHex, isPreOwned]);

  const [frontTexture, setFrontTexture] = useState<THREE.Texture>(proceduralTextures.coverTex);

  useEffect(() => {
    setFrontTexture(proceduralTextures.coverTex);
    const proxyUrl = resolveProxyCoverUrl(item.coverUrl);
    if (!proxyUrl) return;

    let cancelled = false;
    let loadedTex: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      proxyUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = gl.capabilities.getMaxAnisotropy();
        loadedTex = tex;
        setFrontTexture(tex);
      },
      undefined,
      () => {
        // Keep procedural cover fallback
      },
    );

    return () => {
      cancelled = true;
      loadedTex?.dispose();
    };
  }, [gl, item.coverUrl, proceduralTextures.coverTex]);

  useEffect(() => {
    return () => {
      proceduralTextures.coverTex.dispose();
      proceduralTextures.spineTex.dispose();
    };
  }, [proceduralTextures]);

  useFrame(({ clock }, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;
    const dt = Math.min(rawDelta, 0.05);
    const elapsed = clock.getElapsedTime();

    const targetHover = hovered && !isSelected ? 1 : 0;
    const targetPull = isSelected ? 1 : 0;

    animRef.current.hoverOffset = THREE.MathUtils.damp(
      animRef.current.hoverOffset,
      targetHover,
      9,
      dt,
    );
    animRef.current.pullAmount = THREE.MathUtils.damp(
      animRef.current.pullAmount,
      targetPull,
      8,
      dt,
    );

    const floatY = isWishlist ? Math.sin(elapsed * 1.6 + index) * 0.035 : 0;

    group.position.x = basePos[0];
    group.position.y =
      basePos[1] +
      floatY +
      animRef.current.hoverOffset * 0.16 +
      animRef.current.pullAmount * 0.25;
    group.position.z =
      basePos[2] +
      animRef.current.hoverOffset * 0.48 +
      animRef.current.pullAmount * 1.65;

    group.rotation.y = THREE.MathUtils.damp(
      group.rotation.y,
      isSelected ? 0.12 : baseRotY,
      8,
      dt,
    );
  });

  return (
    <group
      ref={groupRef}
      position={basePos}
      rotation={[0, baseRotY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
        onHoverChange(item.title);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = 'default';
        onHoverChange(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(item);
      }}
    >
      {/* Part 1: Pages Block */}
      <mesh castShadow={!isSoftwareGl && !isWishlist}>
        <boxGeometry args={[0.92, 1.56, 0.26]} />
        <meshStandardMaterial color="#f2ead7" roughness={0.9} metalness={0} />
      </mesh>

      {/* Part 2: Front Cover Board with Texture Map */}
      <mesh position={[0, 0, 0.145]} castShadow={!isSoftwareGl && !isWishlist}>
        <boxGeometry args={[0.98, 1.62, 0.035]} />
        <meshStandardMaterial
          map={frontTexture}
          roughness={isWishlist ? 0.25 : 0.62}
          metalness={isWishlist ? 0.2 : 0.08}
          transparent={isWishlist}
          opacity={isWishlist ? 0.56 : 1}
          emissive={isWishlist ? '#c59b27' : hovered ? '#2c220a' : '#000000'}
          emissiveIntensity={isWishlist ? 0.28 : hovered ? 0.25 : 0}
        />
      </mesh>

      {/* Part 3: Back Cover Board */}
      <mesh position={[0, 0, -0.145]}>
        <boxGeometry args={[0.98, 1.62, 0.035]} />
        <meshStandardMaterial
          map={proceduralTextures.spineTex}
          roughness={0.55}
          metalness={0.12}
          transparent={isWishlist}
          opacity={isWishlist ? 0.65 : 1}
        />
      </mesh>

      {/* Part 4: Spine */}
      <mesh position={[-0.48, 0, 0]}>
        <boxGeometry args={[0.05, 1.62, 0.32]} />
        <meshStandardMaterial
          map={proceduralTextures.spineTex}
          roughness={0.55}
          metalness={0.12}
          transparent={isWishlist}
          opacity={isWishlist ? 0.65 : 1}
          emissive={isWishlist ? '#c59b27' : hovered ? '#3a2d0d' : '#000000'}
          emissiveIntensity={isWishlist ? 0.32 : hovered ? 0.3 : 0}
        />
      </mesh>

      {/* Part 5: Gold Bookmark Ribbon */}
      <mesh position={[0.16, -0.82, 0]} rotation={[0, 0, 0.08]}>
        <boxGeometry args={[0.04, 0.4, 0.02]} />
        <meshPhysicalMaterial color="#c59b27" roughness={0.2} metalness={0.94} />
      </mesh>

      {/* Part 6: Pre-Owned Gold Spine Crest */}
      {isPreOwned && (
        <mesh position={[-0.51, 0.58, 0]}>
          <boxGeometry args={[0.02, 0.14, 0.14]} />
          <meshPhysicalMaterial color="#d4af37" roughness={0.18} metalness={0.95} />
        </mesh>
      )}
    </group>
  );
};

interface SceneContentProps {
  visibleItems: ShelfItemDoc[];
  selectedItem: ShelfItemDoc | null;
  onSelect: (item: ShelfItemDoc) => void;
  onHoverChange: (title: string | null) => void;
  resetSignal: number;
}

const ObsidianShelfScene: React.FC<SceneContentProps> = ({
  visibleItems,
  selectedItem,
  onSelect,
  onHoverChange,
  resetSignal,
}) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();

  useEffect(() => {
    if (resetSignal === 0) return;
    camera.position.set(0, 1.4, 10.5);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.4, 0);
      controlsRef.current.update();
    }
  }, [resetSignal, camera]);

  const maxPerRow = 12;
  const rows = Math.max(2, Math.ceil(Math.max(visibleItems.length, 1) / maxPerRow));
  const shelfWidth = 10.6;
  const shelfSpacingY = 2.65;
  const topRowY = ((rows - 1) * shelfSpacingY) / 2;

  return (
    <>
      <color attach="background" args={['#050507']} />
      <fogExp2 attach="fog" args={['#050507', 0.032]} />

      {/* Studio Environment Map */}
      <Environment resolution={128}>
        <Lightformer intensity={2.2} position={[0, 6, 4]} scale={[12, 3, 1]} color="#fff1d6" />
        <Lightformer intensity={1.2} position={[-6, 2, -4]} scale={[6, 6, 1]} color="#c59b27" />
        <Lightformer intensity={0.8} position={[6, -2, 2]} scale={[6, 6, 1]} color="#8899bb" />
      </Environment>

      {/* Three-Point Warm Obsidian Lighting Rig */}
      <hemisphereLight args={['#8899bb', '#1a1510', 0.55]} />
      <spotLight
        color="#ffe4b5"
        intensity={58}
        distance={36}
        angle={Math.PI / 4}
        penumbra={0.55}
        decay={1.5}
        position={[3.5, 9, 8.5]}
        castShadow={!isSoftwareGl}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight color="#c59b27" intensity={1.15} position={[-6, 5, -6]} />

      <CelestialDustField />

      {/* Floating Shelves */}
      <group>
        {Array.from({ length: rows }).map((_, r) => (
          <FloatingShelfUnit key={`shelf-${r}`} y={topRowY - r * shelfSpacingY} width={shelfWidth} />
        ))}

        {/* Clickable 3D Books */}
        {visibleItems.map((item, idx) => {
          const row = Math.floor(idx / maxPerRow);
          const col = idx % maxPerRow;
          const rowItemsCount = Math.min(maxPerRow, visibleItems.length - row * maxPerRow);
          const spacingX = 0.78;
          const rowStartX = -((rowItemsCount - 1) * spacingX) / 2;
          const shelfY = topRowY - row * shelfSpacingY;
          const posX = rowStartX + col * spacingX;
          const posY = shelfY + 0.89;
          const posZ = 0.05;
          const baseRotY = Math.PI / 2 + ((idx % 3) - 1) * 0.03;

          return (
            <Book3D
              key={item.id}
              item={item}
              index={idx}
              basePos={[posX, posY, posZ]}
              baseRotY={baseRotY}
              isSelected={selectedItem?.id === item.id}
              onSelect={onSelect}
              onHoverChange={onHoverChange}
            />
          );
        })}
      </group>

      <OrbitControls
        ref={controlsRef}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.06}
        minDistance={4.2}
        maxDistance={18}
        maxPolarAngle={Math.PI * 0.65}
        minPolarAngle={Math.PI * 0.2}
        target={[0, 0.4, 0]}
      />
    </>
  );
};

export const ObsidianBookshelf3D: React.FC<ObsidianBookshelf3DProps> = ({
  shelfItems,
  onOpenReader,
  onInspectBook,
  onOpenImportLibrary,
  onExitVault,
}) => {
  const [selectedItem, setSelectedItem] = useState<ShelfItemDoc | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'owned' | 'preowned' | 'wishlist'>('all');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [hoveredTitle, setHoveredTitle] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  const visibleItems = useMemo(() => {
    if (filterMode === 'owned') {
      return shelfItems.filter((i) => i.status !== 'wishlist');
    }
    if (filterMode === 'preowned') {
      return shelfItems.filter(
        (i) =>
          i.isPreOwned ||
          i.status === 'owned_physical' ||
          i.status === 'completed' ||
          i.status === 'currently_reading',
      );
    }
    if (filterMode === 'wishlist') {
      return shelfItems.filter((i) => i.status === 'wishlist');
    }
    return shelfItems;
  }, [shelfItems, filterMode]);

  const selectedBookRecord = selectedItem ? getBookById(selectedItem.bookId) : undefined;
  const selectedIsPreOwned = Boolean(
    selectedItem &&
      (selectedItem.isPreOwned ||
        selectedItem.status === 'owned_physical' ||
        selectedItem.status === 'completed' ||
        selectedItem.status === 'currently_reading'),
  );

  return (
    <div className="relative w-full h-[calc(100vh-73px)] bg-[#050507] text-[#FAF6EE] overflow-hidden select-none">
      <Canvas
        shadows={!isSoftwareGl}
        dpr={isSoftwareGl ? [1, 1] : [1, 2]}
        camera={{ fov: 46, near: 0.1, far: 120, position: [0, 1.4, 10.5] }}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        onPointerMissed={() => setSelectedItem(null)}
      >
        <ObsidianShelfScene
          visibleItems={visibleItems}
          selectedItem={selectedItem}
          onSelect={(clicked) =>
            setSelectedItem((prev) => (prev?.id === clicked.id ? null : clicked))
          }
          onHoverChange={setHoveredTitle}
          resetSignal={resetSignal}
        />
      </Canvas>

      {/* Top-Left Header Overlay */}
      <div className="absolute top-5 left-6 z-10 flex flex-wrap items-center gap-3 pointer-events-auto">
        <div className="bg-[#100F0E]/92 border border-[#C59B27]/30 px-4 py-2.5 flex items-center gap-3">
          <img
            src="/src/assets/images/obsidian_vault_emblem_1795746298000.jpg"
            alt="Obsidian Vault Emblem"
            className="w-8 h-8 object-cover border border-[#C59B27]/40"
          />
          <div>
            <p className="text-[11px] uppercase tracking-widest text-[#C59B27]">
              Obsidian Vault · React Three Fiber
            </p>
            <h2 className="font-serif text-base font-semibold leading-tight text-[#FAF6EE]">
              Personal 3D Library ({visibleItems.length} Editions)
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenImportLibrary}
          className="px-4 py-2.5 bg-[#C59B27] text-[#1E1B18] text-xs font-semibold hover:bg-[#d7ad36] flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Books I Already Own / Have Read
        </button>

        {hoveredTitle && !selectedItem && (
          <div className="hidden lg:block bg-[#100F0E]/92 border border-white/15 px-3.5 py-2 text-xs text-[#FAF6EE]">
            Hovering: <span className="text-[#C59B27] font-medium">{hoveredTitle}</span> — Click to pull from shelf
          </div>
        )}
      </div>

      {/* Top-Right Exit Button */}
      <div className="absolute top-5 right-6 z-10 pointer-events-auto">
        <button
          type="button"
          onClick={onExitVault}
          className="px-4 py-2.5 bg-[#100F0E]/92 border border-white/20 text-xs font-medium text-[#FAF6EE] hover:border-[#C59B27] hover:text-[#C59B27] transition-colors whitespace-nowrap"
        >
          Exit to Daylight Storefront
        </button>
      </div>

      {/* Pulled Book Inspection Card */}
      {selectedItem && (
        <div className="absolute top-24 right-6 z-20 w-80 max-w-[calc(100vw-3rem)] bg-[#100F0E]/95 border border-[#C59B27]/40 p-5 shadow-2xl pointer-events-auto">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#C59B27]">
                {selectedIsPreOwned
                  ? 'Pre-Owned Library'
                  : selectedItem.status === 'wishlist'
                    ? 'Translucent Wishlist'
                    : selectedItem.status === 'rented'
                      ? 'Active Rental'
                      : 'Vault Edition'}
                {' · '}
                {selectedItem.genre}
              </p>
              <h3 className="font-serif text-xl font-semibold text-[#FAF6EE] mt-1">
                {selectedItem.title}
              </h3>
              <p className="text-xs text-[#FAF6EE]/70 mt-0.5">by {selectedItem.author}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              aria-label="Return book to shelf"
              className="p-1.5 text-[#FAF6EE]/60 hover:text-[#FAF6EE]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {typeof selectedItem.rating === 'number' && selectedItem.rating > 0 && (
            <div className="flex items-center gap-1 mb-2 text-[#C59B27]">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className="w-3.5 h-3.5"
                  fill={i < (selectedItem.rating ?? 0) ? '#C59B27' : 'none'}
                />
              ))}
              <span className="text-[11px] text-[#FAF6EE]/65 ml-1">
                {selectedItem.status === 'completed'
                  ? 'Completed'
                  : selectedItem.status === 'currently_reading'
                    ? 'Currently Reading'
                    : 'Physical Shelf'}
              </span>
            </div>
          )}

          <blockquote className="text-xs italic text-[#FAF6EE]/85 border-t border-b border-white/10 py-3 my-3 font-serif">
            “{selectedItem.personalQuote || selectedItem.quote}”
          </blockquote>

          <div className="flex items-center justify-between text-xs text-[#FAF6EE]/65 mb-4 font-mono tabular-nums">
            <span>Progress: p. {selectedItem.currentPage}</span>
            <span>{selectedItem.totalPages} pages</span>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onOpenReader(selectedItem)}
              className="w-full py-2.5 px-4 bg-[#C59B27] text-[#1E1B18] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#d7ad36] transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              Open in 3D Flip-Book Reader
            </button>
            {selectedBookRecord && (
              <button
                type="button"
                onClick={() => onInspectBook(selectedBookRecord)}
                className="w-full py-2 px-4 border border-white/20 text-xs text-[#FAF6EE] hover:border-[#C59B27] transition-colors"
              >
                View Catalog Edition Details
              </button>
            )}
          </div>
        </div>
      )}

      {/* Empty State Prompt */}
      {visibleItems.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-[#100F0E]/92 border border-[#C59B27]/30 px-6 py-5 text-center pointer-events-auto max-w-sm">
            <Sparkles className="w-5 h-5 text-[#C59B27] mx-auto mb-2" />
            <p className="font-serif text-lg mb-1">This Shelf Tier Is Waiting</p>
            <p className="text-xs text-[#FAF6EE]/70 mb-4">
              Import books you already own or have read, claim classics, or add wishlist editions to populate your 3D shelf.
            </p>
            <button
              type="button"
              onClick={onOpenImportLibrary}
              className="px-4 py-2 bg-[#C59B27] text-[#1E1B18] text-xs font-semibold"
            >
              + Add Pre-Owned Books
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center pointer-events-auto max-w-[94vw]">
        <button
          type="button"
          onClick={() => setControlsVisible((v) => !v)}
          className="mb-1.5 px-3 py-1 bg-[#100F0E]/92 border border-white/15 text-[11px] text-[#FAF6EE]/75 hover:text-[#C59B27] flex items-center gap-1.5 whitespace-nowrap"
        >
          {controlsVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          {controlsVisible ? 'Hide Shelf Dock' : 'Show Shelf Dock'}
        </button>

        {controlsVisible && (
          <div className="bg-[#100F0E]/95 border border-white/15 px-4 py-2.5 flex flex-wrap items-center justify-center gap-3 shadow-xl">
            <div className="flex items-center gap-1 bg-white/5 p-1">
              {(['all', 'owned', 'preowned', 'wishlist'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    filterMode === mode
                      ? 'bg-[#C59B27] text-[#1E1B18]'
                      : 'text-[#FAF6EE]/75 hover:text-[#FAF6EE]'
                  }`}
                >
                  {mode === 'all'
                    ? 'All Editions'
                    : mode === 'owned'
                      ? 'Owned & E-Books'
                      : mode === 'preowned'
                        ? 'Pre-Owned'
                        : 'Wishlist'}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-white/15 hidden sm:block" />

            <button
              type="button"
              onClick={() => {
                setSelectedItem(null);
                setResetSignal((s) => s + 1);
              }}
              className="px-3 py-1.5 border border-white/15 text-xs text-[#FAF6EE]/85 hover:border-[#C59B27] hover:text-[#C59B27] flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset View
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
