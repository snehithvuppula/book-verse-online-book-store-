import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  ArrowRight,
  Award,
  BookOpen,
  Crown,
  Layers,
  LogIn,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import type { ThemeId } from '../lib/theme';
import { ThemeSwitcherPill } from './ThemeSwitcherPill';

interface LandingPageProps {
  theme: ThemeId;
  onChangeTheme: (next: ThemeId) => void;
  onGetStarted: () => void;
  onSignInShortcut: () => void;
  catalogCount: number;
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

interface PreviewBookSpec {
  title: string;
  author: string;
  spine: string;
  accent: string;
  x: number;
  h: number;
}

const PREVIEW_BOOKS: PreviewBookSpec[] = [
  { title: 'Dune', author: 'Frank Herbert', spine: '#3D2B1F', accent: '#C59B27', x: -2.1, h: 1.52 },
  { title: '1984', author: 'George Orwell', spine: '#1E2D3A', accent: '#E5E0D5', x: -1.05, h: 1.4 },
  { title: 'Pride & Prejudice', author: 'Jane Austen', spine: '#263B32', accent: '#C59B27', x: 0, h: 1.56 },
  { title: 'Project Hail Mary', author: 'Andy Weir', spine: '#2F2235', accent: '#F59E0B', x: 1.05, h: 1.46 },
  { title: 'Meditations', author: 'Marcus Aurelius', spine: '#4A2525', accent: '#C59B27', x: 2.1, h: 1.38 },
];

function createMiniBookTexture(title: string, author: string, bg: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 384);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#0C0B0A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 220, 348);

  ctx.fillStyle = '#FAF6EE';
  ctx.font = '700 24px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title.slice(0, 18), 128, 170);

  ctx.fillStyle = accent;
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(author.toUpperCase().slice(0, 20), 128, 310);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MiniFloatingBook: React.FC<{
  spec: PreviewBookSpec;
  idx: number;
}> = ({ spec, idx }) => {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const texture = useMemo(
    () => createMiniBookTexture(spec.title, spec.author, spec.spine, spec.accent),
    [spec.title, spec.author, spec.spine, spec.accent],
  );

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;
    const bob = Math.sin(state.clock.elapsedTime * 1.1 + idx * 0.9) * 0.03;
    const targetY = (hovered ? 0.3 : 0) + bob;
    const targetZ = hovered ? 0.45 : 0;
    const targetRotY = hovered ? 0.14 : -0.18;
    grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 7, delta);
    grp.position.z = THREE.MathUtils.damp(grp.position.z, targetZ, 7, delta);
    grp.rotation.y = THREE.MathUtils.damp(grp.rotation.y, targetRotY, 7, delta);
  });

  return (
    <group
      ref={groupRef}
      position={[spec.x, 0, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh position={[0, spec.h / 2, 0]} castShadow>
        <boxGeometry args={[0.74, spec.h, 0.22]} />
        <meshStandardMaterial map={texture} roughness={0.4} metalness={0.18} />
      </mesh>
      <mesh position={[0.372, spec.h / 2, 0]}>
        <boxGeometry args={[0.02, spec.h * 0.95, 0.19]} />
        <meshStandardMaterial color="#EAE3D2" roughness={0.85} />
      </mesh>
    </group>
  );
};

const MiniCelestialStage: React.FC = () => {
  const shelfRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!shelfRef.current) return;
    shelfRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.3) * 0.12;
  });

  return (
    <>
      <color attach="background" args={['#050507']} />
      <fog attach="fog" args={['#050507', 6, 14]} />
      <ambientLight intensity={0.42} />
      <spotLight position={[3, 6, 5]} intensity={1.8} angle={0.6} penumbra={0.6} color="#FFF0D6" />
      <pointLight position={[-4, 2, 3]} intensity={0.9} color="#C59B27" />

      <group ref={shelfRef} position={[0, -0.55, 0]}>
        <mesh position={[0, -0.06, 0]}>
          <boxGeometry args={[5.8, 0.12, 1.35]} />
          <meshStandardMaterial color="#18161A" roughness={0.45} metalness={0.55} />
        </mesh>
        <mesh position={[0, 0.005, 0.676]}>
          <boxGeometry args={[5.8, 0.02, 0.015]} />
          <meshStandardMaterial color="#C59B27" roughness={0.3} metalness={0.85} />
        </mesh>
        {PREVIEW_BOOKS.map((spec, idx) => (
          <MiniFloatingBook key={spec.title} spec={spec} idx={idx} />
        ))}
      </group>
    </>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  onChangeTheme,
  onGetStarted,
  onSignInShortcut,
  catalogCount,
}) => {
  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--header-bg)] backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            BOOK VERSE
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[var(--text-muted)]">
            <a href="#highlights" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0">
              Library
            </a>
            <a href="#highlights" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0">
              3D Shelf
            </a>
            <a href="#highlights" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0">
              3D Reader
            </a>
            <a href="#highlights" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0">
              Concierge
            </a>
            <a href="#highlights" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0">
              Community
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeSwitcherPill theme={theme} onChange={onChangeTheme} compact />
            <button
              type="button"
              onClick={onSignInShortcut}
              className="px-4 py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen Hero Stage */}
      <main className="flex-1 flex flex-col justify-between">
        <section className="max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Hero Story & Primary CTA */}
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-semibold tracking-wider uppercase text-[var(--accent-primary)]">
              BOOK VERSE Literary Ecosystem · Curated & 3D
            </p>

            <h1
              className="font-serif font-semibold leading-[1.06] text-[var(--text-primary)] [text-wrap:balance]"
              style={{ fontSize: 'clamp(2.35rem, 4.3vw, 3.9rem)' }}
            >
              Every cherished volume, from tactile print to an infinite 3D shelf.
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-muted)] max-w-xl leading-relaxed">
              Discover {catalogCount}+ curated books and live Open Library editions, organize pre-owned reads in a celestial 3D vault, turn pages inside a 3D hardcover e-reader, and connect with readers worldwide.
            </p>

            {/* Centered / Prominent Get Started CTA */}
            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={onGetStarted}
                className="px-8 py-4 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] text-sm font-semibold hover:opacity-90 transition-all shadow-lg flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onSignInShortcut}
                className="px-6 py-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] text-sm font-medium hover:border-[var(--accent-secondary)] transition-colors whitespace-nowrap shrink-0"
              >
                Choose Portal & Sign In
              </button>
            </div>

            <div className="pt-4 grid grid-cols-3 gap-4 border-t border-[var(--border-subtle)]">
              <div>
                <p className="font-mono tabular-nums text-xl font-semibold text-[var(--text-primary)]">
                  {catalogCount}+
                </p>
                <p className="text-xs text-[var(--text-muted)]">Real Catalog Editions</p>
              </div>
              <div>
                <p className="font-mono tabular-nums text-xl font-semibold text-[var(--accent-primary)]">
                  3D
                </p>
                <p className="text-xs text-[var(--text-muted)]">Celestial Shelf & Reader</p>
              </div>
              <div>
                <p className="font-mono tabular-nums text-xl font-semibold text-[var(--accent-secondary)]">
                  Live
                </p>
                <p className="text-xs text-[var(--text-muted)]">AI Concierge & Group Chat</p>
              </div>
            </div>
          </div>

          {/* Right Live Floating Preview: 3D Obsidian Bookshelf (#050507) + Reader Flex Card */}
          <div className="lg:col-span-6 relative">
            <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#050507] shadow-2xl">
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between text-xs text-[#FAF6EE]/80">
                <span className="font-serif text-sm font-semibold text-[#FAF6EE]">
                  Live 3D Obsidian Bookshelf Preview
                </span>
                <span className="font-mono text-[11px] text-[#C59B27]">
                  Hover a cover to elevate
                </span>
              </div>

              <div className="h-[290px] sm:h-[320px] w-full bg-[#050507] relative">
                {isSoftwareGl ? (
                  <div className="w-full h-full flex items-end justify-center gap-3 p-6 pb-8 bg-[#050507]">
                    {PREVIEW_BOOKS.map((b) => (
                      <div
                        key={b.title}
                        className="w-16 h-44 border border-[#C59B27]/50 p-2 flex flex-col justify-between transition-transform hover:-translate-y-3"
                        style={{ backgroundColor: b.spine }}
                      >
                        <span className="text-[9px] text-[#C59B27] font-semibold uppercase">
                          {b.author.split(' ').pop()}
                        </span>
                        <span className="font-serif text-xs font-semibold text-[#FAF6EE] leading-tight">
                          {b.title}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Canvas camera={{ position: [0, 0.9, 5.2], fov: 40 }} dpr={[1, 1.5]}>
                    <MiniCelestialStage />
                  </Canvas>
                )}
              </div>

              {/* Floating Reader Flex Card Preview */}
              <div className="p-4 sm:p-5 bg-[#0B0A0E] border-t border-[#C59B27]/25">
                <div className="rounded-xl bg-[#16141A] border border-[#C59B27]/45 p-4 text-[#FAF6EE] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C59B27]">
                      <Award className="w-3.5 h-3.5 shrink-0" />
                      <span>BOOK VERSE Reader Card · Tier IV</span>
                    </div>
                    <p className="font-serif text-lg font-semibold truncate">
                      Grand Bibliophile
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[#FAF6EE]/80">
                      <span>4,280 XP</span>
                      <span aria-hidden="true">·</span>
                      <span>48 Books</span>
                      <span aria-hidden="true">·</span>
                      <span>14,620 Pages Read</span>
                    </div>
                  </div>

                  <div className="rounded-lg bg-white/[0.04] border border-white/10 px-3.5 py-2.5 shrink-0">
                    <p className="text-[10px] uppercase tracking-wider text-[#C59B27] flex items-center gap-1">
                      <Crown className="w-3 h-3" />
                      #1 Favorite Book
                    </p>
                    <p className="font-serif text-sm font-semibold text-[#FAF6EE] mt-0.5">
                      Dune
                    </p>
                    <p className="text-[11px] text-[#FAF6EE]/65">Frank Herbert</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Key Highlights Bento Section */}
        <section
          id="highlights"
          className="max-w-[1280px] w-full mx-auto px-4 sm:px-8 pb-16 pt-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-secondary)]">
                Inside the Ecosystem
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold mt-1">
                Five Literary Experiences, One Account
              </h2>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="text-xs font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-1 whitespace-nowrap"
            >
              Launch BOOK VERSE
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="lg:col-span-2 rounded-2xl p-6 bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md space-y-2.5">
              <BookOpen className="w-5 h-5 text-[var(--accent-primary)]" />
              <h3 className="font-serif text-lg font-semibold">01. 500+ Real Books</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Curated catalog paired with live Open Library, Google Books, and full-text Project Gutenberg classics across 10 genres.
              </p>
            </div>

            <div className="lg:col-span-2 rounded-2xl p-6 bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md space-y-2.5">
              <Layers className="w-5 h-5 text-[var(--accent-secondary)]" />
              <h3 className="font-serif text-lg font-semibold">02. 3D Black-Space Shelf</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Orbit a celestial dark-space bookshelf populated with your owned, rented, wishlisted, and pre-owned physical volumes.
              </p>
            </div>

            <div className="lg:col-span-2 rounded-2xl p-6 bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md space-y-2.5">
              <BookOpen className="w-5 h-5 text-[var(--accent-primary)]" />
              <h3 className="font-serif text-lg font-semibold">03. 3D Page-Turn E-Reader</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Hardcover front cover opening animation, tactile paper spread texture, live bookmarking, and keyboard or swipe page curls.
              </p>
            </div>

            <div className="lg:col-span-3 rounded-2xl p-6 bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md space-y-2.5">
              <Sparkles className="w-5 h-5 text-[var(--accent-secondary)]" />
              <h3 className="font-serif text-lg font-semibold">04. AI Mood Concierge</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Describe the weather, pacing, or reading slump you are in to receive tailored literary prescriptions with instant buy, rent, or free-read actions.
              </p>
            </div>

            <div className="lg:col-span-3 rounded-2xl p-6 bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md space-y-2.5">
              <MessageSquare className="w-5 h-5 text-[var(--accent-primary)]" />
              <h3 className="font-serif text-lg font-semibold">05. Global Group Chat & Flex Cards</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Channel-based global reading rooms with live typing indicators, reply threading, emoji reactions, and shareable PNG Reader Flex Cards.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] py-6 px-4 sm:px-8">
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <span className="font-serif font-semibold text-[var(--text-primary)]">BOOK VERSE</span>
            <span aria-hidden="true">·</span>
            <span>Editorial Bookstore, Obsidian 3D Vault & Global Literary Community</span>
          </div>
          <button
            type="button"
            onClick={onGetStarted}
            className="font-semibold text-[var(--accent-primary)] hover:underline"
          >
            Get Started →
          </button>
        </div>
      </footer>
    </div>
  );
};
