import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Heart,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  Search,
  Shield,
  ShoppingBag,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
  testConnection,
} from './lib/firebase';
import {
  applyThemeToDocument,
  getStoredTheme,
  type ThemeId,
} from './lib/theme';
import { ALL_MOODS, CATALOG_BOOKS, GENRE_CATEGORIES, getBookById } from './data/catalog';
import { computeReaderXp, getReaderTier } from './lib/readerLevel';
import {
  filterCatalogBooks,
  formatPublicationYear,
  getReaderInitials,
} from './lib/bookHelpers.js';
import type {
  BookFormatFilter,
  BookRecord,
  CartItem,
  MissingRequestDoc,
  OrderDoc,
  OrderStatus,
  ShelfItemDoc,
  UserPrivateInfoDoc,
  UserProfileDoc,
  UserRoleView,
} from './types/wtmp';
import { BookCover } from './components/BookCover';
import { ObsidianBookshelf3D } from './components/ObsidianBookshelf3D';
import { FlipBookReader3D } from './components/FlipBookReader3D';
import { AuthorSpotlightView } from './components/AuthorSpotlightModal';
import { ReaderFlexCard } from './components/ReaderFlexCard';
import { MoodConciergeDrawer } from './components/MoodConciergeDrawer';
import { CommunityServerView } from './components/CommunityServerView';
import { OrdersAndStashView } from './components/OrdersAndStashView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { StaffPortalView } from './components/StaffPortalView';
import { LandingPage } from './components/LandingPage';
import { LoginPortalPage } from './components/LoginPortalPage';
import { ThemeSwitcherPill } from './components/ThemeSwitcherPill';
import {
  BookDetailModal,
  CartBagDrawer,
  MissingBookRequestModal,
} from './components/BookDetailAndBagModals';
import {
  PersonalLibraryImportModal,
  type ImportedLibraryBookInput,
} from './components/PersonalLibraryImportModal';

type EntryStage = 'landing' | 'login' | 'app';
type ActiveSection = 'catalog' | 'vault3d' | 'stash' | 'community' | 'author';

const PAGE_SIZE = 24;

function buildInitialDemoShelf(userId: string): ShelfItemDoc[] {
  return CATALOG_BOOKS.slice(0, 6).map((b, i) => ({
    id: `demo_${b.id}`,
    userId,
    bookId: b.id,
    title: b.title,
    author: b.author,
    genre: String(b.genre),
    coverUrl: b.coverUrl,
    quote: b.quote,
    status: i === 5 ? 'wishlist' : i === 0 ? 'completed' : i === 1 ? 'currently_reading' : 'ebook_free',
    isPreOwned: i === 0 || i === 1,
    rating: i === 0 ? 5 : undefined,
    gutenbergId: b.gutenbergId,
    currentPage: i === 0 ? b.pages : i === 1 ? Math.round(b.pages * 0.45) : 1,
    totalPages: b.pages,
    bookmarks: [],
  }));
}

function buildInitialDemoOrders(userId: string, customerName: string): OrderDoc[] {
  const b1 = CATALOG_BOOKS[0];
  const b2 = CATALOG_BOOKS[2] ?? CATALOG_BOOKS[1];
  const in14Days = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  return [
    {
      id: 'ord_demo_1001',
      userId,
      customerName,
      shippingAddress: '221B Baker Street, London',
      bookId: b1.id,
      bookTitle: b1.title,
      bookAuthor: b1.author,
      coverUrl: b1.coverUrl,
      orderType: 'purchase',
      status: 'Ordered',
      totalAmount: b1.price,
      repurchased: false,
    },
    {
      id: 'ord_demo_1002',
      userId,
      customerName,
      shippingAddress: '48 Mercer Street, New York',
      bookId: b2.id,
      bookTitle: b2.title,
      bookAuthor: b2.author,
      coverUrl: b2.coverUrl,
      orderType: 'rental',
      status: 'Packed',
      totalAmount: b2.rentPrice14,
      rentalDays: 14,
      rentalExpiresAt: in14Days,
      repurchased: false,
    },
  ];
}

function buildInitialDemoRequests(userId: string, requesterName: string): MissingRequestDoc[] {
  return [
    {
      id: 'req_demo_1',
      userId,
      requesterName,
      title: 'The Shadow of the Wind',
      author: 'Carlos Ruiz Zafón',
      genre: 'Mystery & Thriller',
      reason: 'Annotated Barcelona collector edition requested by the weekend reading club.',
      status: 'pending',
    },
  ];
}

export default function App() {
  const [theme, setTheme] = useState<ThemeId>(() => getStoredTheme());
  const [entryStage, setEntryStage] = useState<EntryStage>('landing');
  const [portalChoice, setPortalChoice] = useState<UserRoleView>('Customer');
  const [demoRole, setDemoRole] = useState<UserRoleView | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);

  const [roleView, setRoleView] = useState<UserRoleView>('Customer');
  const [activeSection, setActiveSection] = useState<ActiveSection>('catalog');
  const [spotlightAuthor, setSpotlightAuthor] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Persistent Firestore State
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfoDoc | null>(null);
  const [firestoreBooks, setFirestoreBooks] = useState<BookRecord[]>([]);
  const [shelfItems, setShelfItems] = useState<ShelfItemDoc[]>([]);
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [missingRequests, setMissingRequests] = useState<MissingRequestDoc[]>([]);
  const [staffUids, setStaffUids] = useState<Array<{ uid: string; grantedBy: string }>>([]);
  const [adminUids, setAdminUids] = useState<Array<{ uid: string; grantedBy: string }>>([]);

  // Local Demo / Unverified-Email Session State (prevents Firestore permission failures)
  const [demoProfile, setDemoProfile] = useState<UserProfileDoc>(() => {
    const baseXp = computeReaderXp(5, 42, 4, 480);
    return {
      uid: 'demo_reader',
      displayName: 'Demo Bibliophile',
      countryTag: 'Global',
      favoriteGenre: CATALOG_BOOKS[0]?.genre ? String(CATALOG_BOOKS[0].genre) : 'Fiction',
      xp: baseXp,
      pagesTurned: 42,
      pagesRead: 480,
      booksOwnedCount: 5,
      readingCapacity: 4,
      favoriteBookId: CATALOG_BOOKS[0]?.id,
      favoriteBookTitle: CATALOG_BOOKS[0]?.title,
      favoriteBookAuthor: CATALOG_BOOKS[0]?.author,
      favoriteBookCover: CATALOG_BOOKS[0]?.coverUrl,
      favoriteBookQuote: CATALOG_BOOKS[0]?.quote,
    };
  });
  const [demoAddress, setDemoAddress] = useState('221B Baker Street, London');
  const [demoShelfItems, setDemoShelfItems] = useState<ShelfItemDoc[]>(() =>
    buildInitialDemoShelf('demo_reader'),
  );
  const [demoOrders, setDemoOrders] = useState<OrderDoc[]>(() =>
    buildInitialDemoOrders('demo_reader', 'Demo Bibliophile'),
  );
  const [demoRequests, setDemoRequests] = useState<MissingRequestDoc[]>(() =>
    buildInitialDemoRequests('demo_reader', 'Demo Bibliophile'),
  );
  const [demoCatalogOverrides, setDemoCatalogOverrides] = useState<Record<string, BookRecord>>({});
  const [demoStaffUids, setDemoStaffUids] = useState<Array<{ uid: string; grantedBy: string }>>([]);
  const [demoAdminUids, setDemoAdminUids] = useState<Array<{ uid: string; grantedBy: string }>>([]);

  // Catalog Filters & Open Library Integration
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [selectedAuthor, setSelectedAuthor] = useState<string>('All');
  const [selectedMood, setSelectedMood] = useState<string>('All');
  const [selectedFormat, setSelectedFormat] = useState<BookFormatFilter>('All');
  const [currentPage, setCurrentPage] = useState(1);

  const [openLibBooks, setOpenLibBooks] = useState<BookRecord[]>([]);
  const [openLibLoading, setOpenLibLoading] = useState(false);
  const [openLibActive, setOpenLibActive] = useState(false);

  // Interactive Drawers & Modals
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [conciergeOpen, setConciergeOpen] = useState(false);
  const [missingModalOpen, setMissingModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [inspectedBook, setInspectedBook] = useState<BookRecord | null>(null);
  const [activeReaderItem, setActiveReaderItem] = useState<ShelfItemDoc | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  // Apply and persist theme selection immediately
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Close profile dropdown on outside click
  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [profileMenuOpen]);

  // Test Firestore connection on mount
  useEffect(() => {
    testConnection();
  }, []);

  // Subscribe to public Firestore catalog additions / stock overrides
  useEffect(() => {
    const q = query(collection(db, 'catalog_books'), orderBy('updatedAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs: BookRecord[] = [];
        snap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const base = getBookById(String(data.id ?? d.id));
          const title = String(data.title ?? base?.title ?? 'Untitled');
          const author = String(data.author ?? base?.author ?? 'Unknown');
          const price = Number(data.price ?? base?.price ?? 18.5);
          docs.push({
            id: String(data.id ?? d.id),
            title,
            author,
            genre: String(data.genre ?? base?.genre ?? 'Fiction'),
            year: Number(data.year ?? base?.year ?? 2024),
            pages: Number(data.pages ?? base?.pages ?? 280),
            price,
            rentPrice7: base?.rentPrice7 ?? Number((price * 0.24).toFixed(2)),
            rentPrice14: base?.rentPrice14 ?? Number((price * 0.36).toFixed(2)),
            rentPrice30: base?.rentPrice30 ?? Number((price * 0.48).toFixed(2)),
            stock: Number(data.stock ?? base?.stock ?? 15),
            salesCount: Number(data.salesCount ?? base?.salesCount ?? 1),
            quote: String(data.quote ?? base?.quote ?? 'Curated into the BOOK VERSE archive.'),
            summary: String(data.summary ?? base?.summary ?? `Edition of ${title} by ${author}.`),
            coverUrl: String(data.coverUrl ?? base?.coverUrl ?? ''),
            gutenbergId: Number(data.gutenbergId ?? base?.gutenbergId ?? 0) || undefined,
            isPublicDomain: Boolean(data.isPublicDomain ?? base?.isPublicDomain ?? false),
            hasPremiumEbook: !Boolean(data.isPublicDomain ?? base?.isPublicDomain ?? false),
            moods: base?.moods ?? ['Curated'],
            spineColor: base?.spineColor ?? '#263B32',
            accentColor: base?.accentColor ?? '#C59B27',
          });
        });
        setFirestoreBooks(docs);
      },
      (err) => {
        console.warn('Catalog listener notice:', err);
      },
    );
    return () => unsub();
  }, []);

  // Merge 546 curated seed books with Firestore catalog overrides & local demo overrides
  const combinedCatalog = useMemo(() => {
    const map = new Map<string, BookRecord>();
    for (const b of CATALOG_BOOKS) {
      map.set(b.id, b);
    }
    for (const fb of firestoreBooks) {
      map.set(fb.id, fb);
    }
    for (const [id, dbBook] of Object.entries(demoCatalogOverrides)) {
      map.set(id, dbBook);
    }
    return Array.from(map.values());
  }, [firestoreBooks, demoCatalogOverrides]);

  const firestoreCatalogIds = useMemo(
    () => new Set(firestoreBooks.map((b) => sanitizeId(b.id))),
    [firestoreBooks],
  );

  // Auth listener + role check + profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setIsStaff(false);
        setUserProfile(null);
        setPrivateInfo(null);
        setShelfItems([]);
        setOrders([]);
        setMissingRequests([]);
        setStaffUids([]);
        setAdminUids([]);
        setAuthReady(true);
        return;
      }

      if (!nextUser.emailVerified) {
        // Initialize local fallback profile cleanly until email is verified
        setIsAdmin(false);
        setIsStaff(false);
        setDemoProfile((prev) => ({
          ...prev,
          uid: nextUser.uid,
          displayName: nextUser.displayName || nextUser.email?.split('@')[0] || prev.displayName,
        }));
        setAuthReady(true);
        return;
      }

      try {
        const isBootAdmin =
          nextUser.emailVerified && nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL;
        const [adminSnap, staffSnap, userSnap, privSnap] = await Promise.all([
          getDoc(doc(db, 'admins', nextUser.uid)),
          getDoc(doc(db, 'staff', nextUser.uid)),
          getDoc(doc(db, 'users', nextUser.uid)),
          getDoc(doc(db, 'users', nextUser.uid, 'private', 'info')),
        ]);

        const adminFlag = isBootAdmin || adminSnap.exists();
        const staffFlag = adminFlag || staffSnap.exists();
        setIsAdmin(adminFlag);
        setIsStaff(staffFlag);

        if (!userSnap.exists()) {
          const initialProfile: UserProfileDoc = {
            uid: nextUser.uid,
            displayName: (nextUser.displayName || nextUser.email?.split('@')[0] || 'Reader').slice(0, 80),
            countryTag: 'Global',
            favoriteGenre: 'Fiction',
            xp: 40,
            pagesTurned: 0,
            pagesRead: 0,
            booksOwnedCount: 0,
            readingCapacity: 2,
          };
          await setDoc(doc(db, 'users', nextUser.uid), {
            ...initialProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!privSnap.exists()) {
          await setDoc(doc(db, 'users', nextUser.uid, 'private', 'info'), {
            uid: nextUser.uid,
            email: (nextUser.email || '').slice(0, 160),
            shippingAddress: '221B Baker Street, London',
            phone: '',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Auth bootstrap check error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Attach authenticated Firestore listeners (only for verified Firebase accounts)
  useEffect(() => {
    if (!user || !user.emailVerified) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfileDoc);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`),
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', user.uid, 'private', 'info'),
      (snap) => {
        if (snap.exists()) {
          setPrivateInfo(snap.data() as UserPrivateInfoDoc);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/info`),
    );

    const shelfQ = query(collection(db, 'shelf_items'), where('userId', '==', user.uid));
    const unsubShelf = onSnapshot(
      shelfQ,
      (snap) => {
        const list: ShelfItemDoc[] = [];
        snap.forEach((d) => list.push(d.data() as ShelfItemDoc));
        setShelfItems(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'shelf_items'),
    );

    const ordersQ = isStaff
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'orders'), where('userId', '==', user.uid));
    const unsubOrders = onSnapshot(
      ordersQ,
      (snap) => {
        const list: OrderDoc[] = [];
        snap.forEach((d) => list.push(d.data() as OrderDoc));
        list.sort((a, b) => (a.id < b.id ? 1 : -1));
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders'),
    );

    const reqQ = isAdmin
      ? query(collection(db, 'missing_requests'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'missing_requests'), where('userId', '==', user.uid));
    const unsubReqs = onSnapshot(
      reqQ,
      (snap) => {
        const list: MissingRequestDoc[] = [];
        snap.forEach((d) => list.push(d.data() as MissingRequestDoc));
        setMissingRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'missing_requests'),
    );

    let unsubStaff: (() => void) | undefined;
    let unsubAdmins: (() => void) | undefined;
    if (isAdmin) {
      unsubStaff = onSnapshot(collection(db, 'staff'), (snap) => {
        const list: Array<{ uid: string; grantedBy: string }> = [];
        snap.forEach((d) => {
          const data = d.data() as { uid: string; grantedBy: string };
          list.push(data);
        });
        setStaffUids(list);
      });
      unsubAdmins = onSnapshot(collection(db, 'admins'), (snap) => {
        const list: Array<{ uid: string; grantedBy: string }> = [];
        snap.forEach((d) => {
          const data = d.data() as { uid: string; grantedBy: string };
          list.push(data);
        });
        setAdminUids(list);
      });
    }

    return () => {
      unsubProfile();
      unsubPrivate();
      unsubShelf();
      unsubOrders();
      unsubReqs();
      unsubStaff?.();
      unsubAdmins?.();
    };
  }, [user, isAdmin, isStaff]);

  // Derived Session State (Cloud vs Demo / Local)
  const isCloudVerified = Boolean(user && user.emailVerified && !demoRole);
  const isDemoMode = Boolean(demoRole || (user && !user.emailVerified));
  const isSignedIn = Boolean(user || demoRole);

  const effectiveProfile: UserProfileDoc | null = isCloudVerified
    ? userProfile
    : isDemoMode
      ? demoProfile
      : null;

  const effectiveShelfItems = isCloudVerified ? shelfItems : demoShelfItems;
  const effectiveOrders = isCloudVerified ? orders : demoOrders;
  const effectiveMissingRequests = isCloudVerified ? missingRequests : demoRequests;
  const effectiveShippingAddress = isCloudVerified
    ? privateInfo?.shippingAddress || ''
    : demoAddress;
  const effectiveIsAdmin = isCloudVerified
    ? isAdmin
    : demoRole === 'Admin' || portalChoice === 'Admin';
  const effectiveIsStaff = isCloudVerified
    ? isStaff
    : demoRole === 'Admin' ||
      demoRole === 'Staff' ||
      portalChoice === 'Admin' ||
      portalChoice === 'Staff';

  // Entry Flow Auth Handlers
  const handleEmailAuth = async (
    mode: 'signin' | 'signup',
    email: string,
    password: string,
    displayName: string,
  ) => {
    const cred =
      mode === 'signin'
        ? await signInWithEmail(email, password)
        : await signUpWithEmail(email, password, displayName);
    setDemoRole(null);
    setRoleView(portalChoice);
    setActiveSection('catalog');
    setEntryStage('app');
    if (cred.user && !cred.user.emailVerified) {
      showToast(
        `Signed in to BOOK VERSE (${portalChoice} Portal) in local session mode until email is verified.`,
      );
    } else {
      showToast(`Welcome to BOOK VERSE (${portalChoice} Portal).`);
    }
  };

  const handleGoogleSignIn = async () => {
    await signInWithGoogle();
    setDemoRole(null);
    setRoleView(portalChoice);
    setActiveSection('catalog');
    setEntryStage('app');
    showToast(`Signed in to BOOK VERSE (${portalChoice} Portal).`);
  };

  const handleDemoSignIn = () => {
    const label =
      portalChoice === 'Admin'
        ? 'Demo Admin'
        : portalChoice === 'Staff'
          ? 'Demo Staff Lead'
          : 'Demo Bibliophile';
    setDemoRole(portalChoice);
    setDemoProfile((prev) => ({
      ...prev,
      displayName: label,
    }));
    setRoleView(portalChoice);
    setActiveSection('catalog');
    setEntryStage('app');
    showToast(`Entered BOOK VERSE as ${label} (${portalChoice} Portal).`);
  };

  const handleSignInFromApp = async () => {
    try {
      await signInWithGoogle();
      setDemoRole(null);
      showToast('Connected to BOOK VERSE Cloud with Google.');
    } catch (err) {
      console.error('Sign-in failed:', err);
      showToast('Google sign-in popup was cancelled.');
    }
  };

  const handleLogOut = async () => {
    setProfileMenuOpen(false);
    await signOutUser();
    setDemoRole(null);
    setRoleView('Customer');
    setActiveSection('catalog');
    setEntryStage('landing');
    showToast('Logged out of BOOK VERSE.');
  };

  const requireSignIn = () => {
    if (isDemoMode && !isCloudVerified) {
      showToast('Sign in with Google to enable real-time cloud sync across devices.');
      handleSignInFromApp();
      return;
    }
    setEntryStage('login');
  };

  // Distinct Authors for Filter Dropdown (top 75 by volume count)
  const topAuthors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of combinedCatalog) {
      counts.set(b.author, (counts.get(b.author) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 75)
      .map(([name]) => name);
  }, [combinedCatalog]);

  const activeCatalogPool = openLibActive ? openLibBooks : combinedCatalog;

  const filteredCatalog = useMemo(
    () =>
      filterCatalogBooks(activeCatalogPool, {
        searchQuery,
        selectedGenre,
        selectedAuthor,
        selectedMood,
        selectedFormat,
      }),
    [
      activeCatalogPool,
      searchQuery,
      selectedGenre,
      selectedAuthor,
      selectedMood,
      selectedFormat,
    ],
  );

  const totalPages = Math.max(1, Math.ceil(filteredCatalog.length / PAGE_SIZE));
  const paginatedBooks = useMemo(() => {
    const safePage = Math.min(currentPage, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCatalog.slice(start, start + PAGE_SIZE);
  }, [filteredCatalog, currentPage, totalPages]);

  const handleOpenLibrarySearch = async () => {
    const q = searchQuery.trim();
    if (!q) {
      setOpenLibActive(false);
      return;
    }
    setOpenLibLoading(true);
    try {
      const res = await fetch(`/api/openlibrary/search?q=${encodeURIComponent(q)}&page=1`);
      const data = (await res.json()) as {
        books?: Array<{
          olid: string;
          title: string;
          author: string;
          year: number;
          pages: number;
          coverUrl: string;
          genre: string;
          quote: string;
        }>;
      };
      const mapped: BookRecord[] = (data.books ?? []).map((ob, idx) => ({
        id: sanitizeId(`ol_${ob.olid || idx}_${ob.title}`),
        title: ob.title,
        author: ob.author,
        genre: ob.genre || 'Fiction',
        year: ob.year || 2000,
        pages: ob.pages || 260,
        price: 19.5,
        rentPrice7: 4.75,
        rentPrice14: 6.95,
        rentPrice30: 9.25,
        stock: 14,
        salesCount: 64,
        quote: ob.quote || `Indexed live from Open Library — ${ob.title} by ${ob.author}.`,
        summary: `Live Open Library edition of "${ob.title}" by ${ob.author} (${ob.year}). Available for physical acquisition, 7/14/30-day rental, or 3D Obsidian Shelf tracking.`,
        coverUrl: ob.coverUrl || '',
        olid: ob.olid,
        isPublicDomain: false,
        hasPremiumEbook: true,
        moods: ['Open Library Discovery'],
        spineColor: '#2E4057',
        accentColor: '#C59B27',
      }));
      setOpenLibBooks(mapped);
      setOpenLibActive(true);
      setCurrentPage(1);
    } catch {
      showToast('Open Library search temporarily unreachable.');
    } finally {
      setOpenLibLoading(false);
    }
  };

  const wishlistedIds = useMemo(
    () => new Set(effectiveShelfItems.filter((i) => i.status === 'wishlist').map((i) => i.bookId)),
    [effectiveShelfItems],
  );

  // Persist XP & profile counters safely (Cloud or Demo)
  const syncUserStats = async (
    nextBooksOwnedDelta: number,
    nextPagesTurnedDelta: number,
    nextCapDelta: number,
    genreHint?: string,
    nextPagesReadDelta = 0,
  ) => {
    if (!isCloudVerified) {
      setDemoProfile((prev) => {
        const booksOwnedCount = Math.max(0, Math.round(prev.booksOwnedCount + nextBooksOwnedDelta));
        const pagesTurned = Math.max(0, Math.round(prev.pagesTurned + nextPagesTurnedDelta));
        const pagesRead = Math.max(0, Math.round((prev.pagesRead ?? 0) + nextPagesReadDelta));
        const readingCapacity = Math.max(0, Math.round(prev.readingCapacity + nextCapDelta));
        const xp = computeReaderXp(booksOwnedCount, pagesTurned, readingCapacity, pagesRead);
        return {
          ...prev,
          booksOwnedCount,
          pagesTurned,
          pagesRead,
          readingCapacity,
          xp,
          favoriteGenre: genreHint ? genreHint.slice(0, 60) : prev.favoriteGenre,
        };
      });
      return;
    }
    if (!user || !userProfile) return;
    const booksOwnedCount = Math.max(0, Math.round(userProfile.booksOwnedCount + nextBooksOwnedDelta));
    const pagesTurned = Math.max(0, Math.round(userProfile.pagesTurned + nextPagesTurnedDelta));
    const pagesRead = Math.max(0, Math.round((userProfile.pagesRead ?? 0) + nextPagesReadDelta));
    const readingCapacity = Math.max(0, Math.round(userProfile.readingCapacity + nextCapDelta));
    const xp = computeReaderXp(booksOwnedCount, pagesTurned, readingCapacity, pagesRead);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        booksOwnedCount,
        pagesTurned,
        pagesRead,
        readingCapacity,
        xp,
        favoriteGenre: genreHint ? genreHint.slice(0, 60) : userProfile.favoriteGenre,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleImportPersonalBooks = async (entries: ImportedLibraryBookInput[]) => {
    if (!isSignedIn || !effectiveProfile) {
      requireSignIn();
      return;
    }
    if (entries.length === 0) return;

    let newBooksDelta = 0;
    let addedPagesRead = 0;
    let lastGenre = effectiveProfile.favoriteGenre;

    if (!isCloudVerified) {
      const nextShelf = [...demoShelfItems];
      for (const entry of entries) {
        const cleanBookId = sanitizeId(entry.bookId).slice(0, 80) || `book_${Date.now()}`;
        const itemId = sanitizeId(`${effectiveProfile.uid}_${cleanBookId}`).slice(0, 128);
        const existingIdx = nextShelf.findIndex(
          (s) => s.bookId === cleanBookId || s.bookId === entry.bookId || s.id === itemId,
        );
        const safePages = Math.min(20000, Math.max(1, Math.round(entry.pages || 280)));
        const targetCurrentPage =
          entry.status === 'completed'
            ? safePages
            : entry.status === 'currently_reading'
              ? Math.max(1, Math.min(safePages, Math.round(safePages * 0.4)))
              : 1;
        const safeRating = Math.min(5, Math.max(0, Math.round(entry.rating ?? 5)));
        const safePersonalQuote = (entry.personalQuote || '').trim().slice(0, 500);

        if (existingIdx >= 0) {
          const prevItem = nextShelf[existingIdx];
          const prevAdded =
            prevItem.status === 'completed'
              ? prevItem.totalPages
              : prevItem.status === 'currently_reading'
                ? prevItem.currentPage
                : 0;
          const nextAdded =
            entry.status === 'completed'
              ? safePages
              : entry.status === 'currently_reading'
                ? targetCurrentPage
                : 0;
          addedPagesRead += Math.max(0, nextAdded - prevAdded);
          nextShelf[existingIdx] = {
            ...prevItem,
            status: entry.status,
            isPreOwned: true,
            rating: safeRating,
            personalQuote: safePersonalQuote,
            currentPage: targetCurrentPage,
            totalPages: safePages,
          };
        } else {
          newBooksDelta += 1;
          if (entry.status === 'completed') addedPagesRead += safePages;
          else if (entry.status === 'currently_reading') addedPagesRead += targetCurrentPage;
          nextShelf.unshift({
            id: itemId,
            userId: effectiveProfile.uid,
            bookId: cleanBookId,
            title: (entry.title || 'Untitled').slice(0, 200),
            author: (entry.author || 'Unknown Author').slice(0, 140),
            genre: (entry.genre || 'Fiction').slice(0, 60),
            coverUrl: (entry.coverUrl || '').slice(0, 500),
            quote: (entry.personalQuote || entry.quote || 'Added to personal library.').slice(0, 500),
            status: entry.status,
            isPreOwned: true,
            rating: safeRating,
            personalQuote: safePersonalQuote,
            source: (entry.source || 'import').slice(0, 40),
            isbn: (entry.isbn || '').slice(0, 32),
            gutenbergId: 0,
            currentPage: targetCurrentPage,
            totalPages: safePages,
            bookmarks: [],
          });
        }
        if (entry.genre) lastGenre = entry.genre;
      }
      setDemoShelfItems(nextShelf);
      await syncUserStats(newBooksDelta, 0, newBooksDelta, lastGenre, addedPagesRead);
      showToast(
        entries.length === 1
          ? `Added "${entries[0].title}" to your 3D Shelf & Flex Card.`
          : `Imported ${entries.length} pre-owned volumes to your 3D Shelf & Flex Card.`,
      );
      return;
    }

    if (!user || !userProfile) return;

    try {
      for (const entry of entries) {
        const cleanBookId = sanitizeId(entry.bookId).slice(0, 80) || `book_${Date.now()}`;
        const itemId = sanitizeId(`${user.uid}_${cleanBookId}`).slice(0, 128);
        const existingShelf = shelfItems.find(
          (s) => s.bookId === cleanBookId || s.bookId === entry.bookId || s.id === itemId,
        );

        const safePages = Math.min(20000, Math.max(1, Math.round(entry.pages || 280)));
        const targetCurrentPage =
          entry.status === 'completed'
            ? safePages
            : entry.status === 'currently_reading'
              ? Math.max(1, Math.min(safePages, Math.round(safePages * 0.4)))
              : 1;
        const safeRating = Math.min(5, Math.max(0, Math.round(entry.rating ?? 5)));
        const safePersonalQuote = (entry.personalQuote || '').trim().slice(0, 500);

        if (existingShelf) {
          const prevAdded =
            existingShelf.status === 'completed'
              ? existingShelf.totalPages
              : existingShelf.status === 'currently_reading'
                ? existingShelf.currentPage
                : 0;
          const nextAdded =
            entry.status === 'completed'
              ? safePages
              : entry.status === 'currently_reading'
                ? targetCurrentPage
                : 0;
          addedPagesRead += Math.max(0, nextAdded - prevAdded);

          await updateDoc(doc(db, 'shelf_items', existingShelf.id), {
            status: entry.status,
            isPreOwned: true,
            rating: safeRating,
            personalQuote: safePersonalQuote,
            currentPage: targetCurrentPage,
            totalPages: safePages,
            updatedAt: serverTimestamp(),
          });
        } else {
          newBooksDelta += 1;
          if (entry.status === 'completed') {
            addedPagesRead += safePages;
          } else if (entry.status === 'currently_reading') {
            addedPagesRead += targetCurrentPage;
          }

          await setDoc(doc(db, 'shelf_items', itemId), {
            id: itemId,
            userId: user.uid,
            bookId: cleanBookId,
            title: (entry.title || 'Untitled').slice(0, 200),
            author: (entry.author || 'Unknown Author').slice(0, 140),
            genre: (entry.genre || 'Fiction').slice(0, 60),
            coverUrl: (entry.coverUrl || '').slice(0, 500),
            quote: (entry.personalQuote || entry.quote || 'Added to personal library.').slice(0, 500),
            status: entry.status,
            isPreOwned: true,
            rating: safeRating,
            personalQuote: safePersonalQuote,
            source: (entry.source || 'import').slice(0, 40),
            isbn: (entry.isbn || '').slice(0, 32),
            gutenbergId: 0,
            currentPage: targetCurrentPage,
            totalPages: safePages,
            bookmarks: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (entry.genre) lastGenre = entry.genre;
      }

      await syncUserStats(
        newBooksDelta,
        0,
        newBooksDelta,
        lastGenre,
        addedPagesRead,
      );
      showToast(
        entries.length === 1
          ? `Added "${entries[0].title}" to your 3D Shelf & Flex Card.`
          : `Imported ${entries.length} pre-owned volumes to your 3D Shelf & Flex Card.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'shelf_items');
    }
  };

  const handleSelectFavoriteBook = async (fav: {
    bookId: string;
    title: string;
    author: string;
    coverUrl: string;
    quote: string;
  }) => {
    if (!isSignedIn) {
      requireSignIn();
      return;
    }
    if (!isCloudVerified) {
      setDemoProfile((prev) => ({
        ...prev,
        favoriteBookId: fav.bookId.slice(0, 128),
        favoriteBookTitle: fav.title.slice(0, 200),
        favoriteBookAuthor: fav.author.slice(0, 140),
        favoriteBookCover: (fav.coverUrl || '').slice(0, 500),
        favoriteBookQuote: (fav.quote || '').slice(0, 500),
      }));
      showToast(`Crowned "${fav.title}" as your #1 All-Time Favorite Book!`);
      return;
    }
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        favoriteBookId: fav.bookId.slice(0, 128),
        favoriteBookTitle: fav.title.slice(0, 200),
        favoriteBookAuthor: fav.author.slice(0, 140),
        favoriteBookCover: (fav.coverUrl || '').slice(0, 500),
        favoriteBookQuote: (fav.quote || '').slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      showToast(`Crowned "${fav.title}" as your #1 All-Time Favorite Book!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleToggleWishlist = async (book: BookRecord) => {
    if (!isSignedIn) {
      requireSignIn();
      return;
    }
    if (!isCloudVerified) {
      const existing = demoShelfItems.find((s) => s.bookId === book.id);
      if (!existing) {
        setDemoShelfItems((prev) => [
          {
            id: sanitizeId(`demo_${book.id}`),
            userId: demoProfile.uid,
            bookId: book.id,
            title: book.title,
            author: book.author,
            genre: String(book.genre),
            coverUrl: book.coverUrl,
            quote: book.quote,
            status: 'wishlist',
            gutenbergId: book.gutenbergId ?? 0,
            currentPage: 1,
            totalPages: Math.max(1, Math.round(book.pages || 240)),
            bookmarks: [],
          },
          ...prev,
        ]);
        showToast(`Added "${book.title}" as a translucent wishlist edition on your 3D Shelf.`);
      } else {
        showToast(`"${book.title}" is already in your personal library.`);
      }
      return;
    }

    if (!user) return;
    const itemId = sanitizeId(`${user.uid}_${book.id}`);
    const existing = shelfItems.find((s) => s.bookId === book.id);
    try {
      if (existing && existing.status === 'wishlist') {
        await updateDoc(doc(db, 'shelf_items', existing.id), {
          status: 'wishlist',
          updatedAt: serverTimestamp(),
        });
        showToast(`"${book.title}" is highlighted on your 3D Obsidian Shelf.`);
      } else if (!existing) {
        await setDoc(doc(db, 'shelf_items', itemId), {
          id: itemId,
          userId: user.uid,
          bookId: book.id.slice(0, 128),
          title: book.title.slice(0, 200),
          author: book.author.slice(0, 140),
          genre: String(book.genre).slice(0, 60),
          coverUrl: (book.coverUrl || '').slice(0, 500),
          quote: (book.quote || '').slice(0, 500),
          status: 'wishlist',
          gutenbergId: book.gutenbergId ?? 0,
          currentPage: 1,
          totalPages: Math.max(1, Math.round(book.pages || 240)),
          bookmarks: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Added "${book.title}" as a translucent wishlist edition on your 3D Shelf.`);
      } else {
        showToast(`"${book.title}" is already in your personal library.`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `shelf_items/${itemId}`);
    }
  };

  const handleReadFreePublicDomain = async (book: BookRecord) => {
    if (!isCloudVerified) {
      const existing = demoShelfItems.find((s) => s.bookId === book.id);
      if (existing) {
        setActiveReaderItem(existing);
        return;
      }
      const newItem: ShelfItemDoc = {
        id: sanitizeId(`demo_${book.id}`),
        userId: demoProfile.uid,
        bookId: book.id,
        title: book.title,
        author: book.author,
        genre: String(book.genre),
        coverUrl: book.coverUrl,
        quote: book.quote,
        status: 'ebook_free',
        gutenbergId: book.gutenbergId ?? 0,
        currentPage: 1,
        totalPages: Math.max(1, Math.round(book.pages || 260)),
        bookmarks: [],
      };
      setDemoShelfItems((prev) => [newItem, ...prev]);
      await syncUserStats(1, 0, 1, String(book.genre));
      setActiveReaderItem(newItem);
      return;
    }

    if (!user) return;
    const itemId = sanitizeId(`${user.uid}_${book.id}`);
    const existing = shelfItems.find((s) => s.bookId === book.id);
    if (existing) {
      setActiveReaderItem(existing);
      return;
    }

    const newItem: ShelfItemDoc = {
      id: itemId,
      userId: user.uid,
      bookId: book.id.slice(0, 128),
      title: book.title.slice(0, 200),
      author: book.author.slice(0, 140),
      genre: String(book.genre).slice(0, 60),
      coverUrl: (book.coverUrl || '').slice(0, 500),
      quote: (book.quote || '').slice(0, 500),
      status: 'ebook_free',
      gutenbergId: book.gutenbergId ?? 0,
      currentPage: 1,
      totalPages: Math.max(1, Math.round(book.pages || 260)),
      bookmarks: [],
    };
    try {
      await setDoc(doc(db, 'shelf_items', itemId), {
        ...newItem,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await syncUserStats(1, 0, 1, String(book.genre));
      setActiveReaderItem(newItem);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shelf_items/${itemId}`);
    }
  };

  const handleClaimGutenbergArchiveBook = async (g: {
    gutenbergId: number;
    title: string;
    author: string;
    coverUrl: string;
  }) => {
    if (!isSignedIn) {
      requireSignIn();
      return;
    }
    const bookId = sanitizeId(`gutenberg_${g.gutenbergId}`);
    if (!isCloudVerified) {
      const newItem: ShelfItemDoc = {
        id: sanitizeId(`demo_${bookId}`),
        userId: demoProfile.uid,
        bookId,
        title: g.title.slice(0, 200),
        author: g.author.slice(0, 140),
        genre: 'Classics',
        coverUrl: (g.coverUrl || '').slice(0, 500),
        quote: `Unabridged Project Gutenberg edition #${g.gutenbergId}.`,
        status: 'ebook_free',
        gutenbergId: g.gutenbergId,
        currentPage: 1,
        totalPages: 320,
        bookmarks: [],
      };
      setDemoShelfItems((prev) => [newItem, ...prev.filter((s) => s.bookId !== bookId)]);
      await syncUserStats(1, 0, 1, 'Classics');
      showToast(`Claimed "${g.title}" into your E-Book Stash!`);
      setActiveReaderItem(newItem);
      return;
    }

    if (!user) return;
    const itemId = sanitizeId(`${user.uid}_${bookId}`);
    const newItem: ShelfItemDoc = {
      id: itemId,
      userId: user.uid,
      bookId,
      title: g.title.slice(0, 200),
      author: g.author.slice(0, 140),
      genre: 'Classics',
      coverUrl: (g.coverUrl || '').slice(0, 500),
      quote: `Unabridged Project Gutenberg edition #${g.gutenbergId}.`,
      status: 'ebook_free',
      gutenbergId: g.gutenbergId,
      currentPage: 1,
      totalPages: 320,
      bookmarks: [],
    };
    try {
      await setDoc(doc(db, 'shelf_items', itemId), {
        ...newItem,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await syncUserStats(1, 0, 1, 'Classics');
      showToast(`Claimed "${g.title}" into your E-Book Stash!`);
      setActiveReaderItem(newItem);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shelf_items/${itemId}`);
    }
  };

  const handleAddToCart = (book: BookRecord, mode: CartItem['mode'], price: number) => {
    setCart((prev) => [...prev, { book, mode, price }]);
    setCartOpen(true);
  };

  const handleCheckout = async (shippingAddress: string) => {
    if (!isSignedIn || cart.length === 0) return;

    const customerName = (
      effectiveProfile?.displayName ||
      user?.displayName ||
      user?.email?.split('@')[0] ||
      'Reader'
    ).slice(0, 100);

    if (!isCloudVerified) {
      setDemoAddress(shippingAddress.slice(0, 300));
      let ownedDelta = 0;
      let capDelta = 0;
      const newOrders: OrderDoc[] = [];
      const nextShelf = [...demoShelfItems];

      for (let i = 0; i < cart.length; i += 1) {
        const entry = cart[i];
        const isRental =
          entry.mode === 'rent7' || entry.mode === 'rent14' || entry.mode === 'rent30';
        const rentalDays =
          entry.mode === 'rent7' ? 7 : entry.mode === 'rent14' ? 14 : entry.mode === 'rent30' ? 30 : 0;
        const rentalExpiresAt = isRental
          ? new Date(Date.now() + rentalDays * 24 * 60 * 60 * 1000).toISOString()
          : '';
        const orderId = sanitizeId(`ord_demo_${Date.now()}_${i}`);
        newOrders.push({
          id: orderId,
          userId: demoProfile.uid,
          customerName,
          shippingAddress: shippingAddress.slice(0, 300),
          bookId: entry.book.id,
          bookTitle: entry.book.title,
          bookAuthor: entry.book.author,
          coverUrl: entry.book.coverUrl,
          orderType: isRental ? 'rental' : 'purchase',
          status: 'Ordered',
          totalAmount: Number(entry.price.toFixed(2)),
          rentalDays,
          rentalExpiresAt,
          repurchased: false,
        });

        const existingIdx = nextShelf.findIndex((s) => s.bookId === entry.book.id);
        const targetStatus =
          entry.mode === 'ebook_premium'
            ? 'ebook_premium'
            : isRental
              ? 'rented'
              : 'owned';

        if (existingIdx >= 0) {
          nextShelf[existingIdx] = {
            ...nextShelf[existingIdx],
            status: targetStatus,
            rentalExpiresAt,
          };
        } else {
          nextShelf.unshift({
            id: sanitizeId(`demo_${entry.book.id}`),
            userId: demoProfile.uid,
            bookId: entry.book.id,
            title: entry.book.title,
            author: entry.book.author,
            genre: String(entry.book.genre),
            coverUrl: entry.book.coverUrl,
            quote: entry.book.quote,
            status: targetStatus,
            gutenbergId: entry.book.gutenbergId ?? 0,
            currentPage: 1,
            totalPages: Math.max(1, Math.round(entry.book.pages || 240)),
            bookmarks: [],
            rentalExpiresAt,
          });
          ownedDelta += 1;
        }
        capDelta += 1;
      }

      setDemoOrders((prev) => [...newOrders, ...prev]);
      setDemoShelfItems(nextShelf);
      await syncUserStats(ownedDelta, 0, capDelta, String(cart[0].book.genre));
      setCart([]);
      showToast('Order placed! Track fulfillment live and inspect your new books in the 3D Shelf.');
      setActiveSection('stash');
      return;
    }

    if (!user) return;
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'private', 'info'),
        {
          uid: user.uid,
          email: (user.email || '').slice(0, 160),
          shippingAddress: shippingAddress.slice(0, 300),
          phone: privateInfo?.phone ?? '',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      let ownedDelta = 0;
      let capDelta = 0;

      for (let i = 0; i < cart.length; i += 1) {
        const entry = cart[i];
        const isRental =
          entry.mode === 'rent7' || entry.mode === 'rent14' || entry.mode === 'rent30';
        const rentalDays =
          entry.mode === 'rent7' ? 7 : entry.mode === 'rent14' ? 14 : entry.mode === 'rent30' ? 30 : 0;
        const rentalExpiresAt = isRental
          ? new Date(Date.now() + rentalDays * 24 * 60 * 60 * 1000).toISOString()
          : '';

        const orderId = sanitizeId(`ord_${Date.now()}_${i}_${user.uid.slice(0, 6)}`);
        await setDoc(doc(db, 'orders', orderId), {
          id: orderId,
          userId: user.uid,
          customerName,
          shippingAddress: shippingAddress.slice(0, 300),
          bookId: entry.book.id.slice(0, 128),
          bookTitle: entry.book.title.slice(0, 200),
          bookAuthor: entry.book.author.slice(0, 140),
          coverUrl: (entry.book.coverUrl || '').slice(0, 500),
          orderType: isRental ? 'rental' : 'purchase',
          status: 'Ordered',
          totalAmount: Number(entry.price.toFixed(2)),
          rentalDays,
          rentalExpiresAt,
          repurchased: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const shelfId = sanitizeId(`${user.uid}_${entry.book.id}`);
        const existingShelf = shelfItems.find((s) => s.bookId === entry.book.id);
        const targetStatus =
          entry.mode === 'ebook_premium'
            ? 'ebook_premium'
            : isRental
              ? 'rented'
              : 'owned';

        if (existingShelf) {
          await updateDoc(doc(db, 'shelf_items', existingShelf.id), {
            status: targetStatus,
            rentalExpiresAt,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'shelf_items', shelfId), {
            id: shelfId,
            userId: user.uid,
            bookId: entry.book.id.slice(0, 128),
            title: entry.book.title.slice(0, 200),
            author: entry.book.author.slice(0, 140),
            genre: String(entry.book.genre).slice(0, 60),
            coverUrl: (entry.book.coverUrl || '').slice(0, 500),
            quote: (entry.book.quote || '').slice(0, 500),
            status: targetStatus,
            gutenbergId: entry.book.gutenbergId ?? 0,
            currentPage: 1,
            totalPages: Math.max(1, Math.round(entry.book.pages || 240)),
            bookmarks: [],
            rentalExpiresAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          ownedDelta += 1;
        }
        capDelta += 1;

        const safeBookId = sanitizeId(entry.book.id);
        if (firestoreCatalogIds.has(safeBookId) && entry.book.stock > 0) {
          await updateDoc(doc(db, 'catalog_books', safeBookId), {
            stock: Math.max(0, entry.book.stock - 1),
            salesCount: entry.book.salesCount + 1,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await syncUserStats(ownedDelta, 0, capDelta, String(cart[0].book.genre));
      setCart([]);
      showToast('Order placed! Track fulfillment live and inspect your new books in the 3D Shelf.');
      setActiveSection('stash');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'orders');
    }
  };

  const handleRepurchaseRental = async (order: OrderDoc) => {
    const catBook = getBookById(order.bookId);
    const fullPrice = catBook ? catBook.price : order.totalAmount + 9.5;
    const newTotal = Math.max(order.totalAmount + 4, Number(fullPrice.toFixed(2)));

    if (!isCloudVerified) {
      setDemoOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, orderType: 'purchase', repurchased: true, totalAmount: newTotal }
            : o,
        ),
      );
      setDemoShelfItems((prev) =>
        prev.map((s) =>
          s.bookId === order.bookId ? { ...s, status: 'owned', rentalExpiresAt: '' } : s,
        ),
      );
      await syncUserStats(1, 0, 1);
      showToast(`"${order.bookTitle}" converted to permanent ownership!`);
      return;
    }

    if (!user) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        orderType: 'purchase',
        repurchased: true,
        totalAmount: newTotal,
        updatedAt: serverTimestamp(),
      });

      const shelfMatch = shelfItems.find((s) => s.bookId === order.bookId);
      if (shelfMatch) {
        await updateDoc(doc(db, 'shelf_items', shelfMatch.id), {
          status: 'owned',
          rentalExpiresAt: '',
          updatedAt: serverTimestamp(),
        });
      }
      await syncUserStats(1, 0, 1);
      showToast(`"${order.bookTitle}" converted to permanent ownership!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleReaderProgress = async (
    itemId: string,
    page: number,
    pagesTurnedDelta: number,
    bookmarks: number[],
  ) => {
    if (!isCloudVerified) {
      setDemoShelfItems((prev) =>
        prev.map((s) =>
          s.id === itemId
            ? { ...s, currentPage: Math.max(1, Math.round(page)), bookmarks: bookmarks.slice(0, 50) }
            : s,
        ),
      );
      if (pagesTurnedDelta > 0) {
        await syncUserStats(0, pagesTurnedDelta, 0);
      }
      return;
    }
    if (!user || itemId.startsWith('preview_')) return;
    try {
      await updateDoc(doc(db, 'shelf_items', itemId), {
        currentPage: Math.max(1, Math.round(page)),
        bookmarks: bookmarks.slice(0, 50),
        updatedAt: serverTimestamp(),
      });
      if (pagesTurnedDelta > 0) {
        await syncUserStats(0, pagesTurnedDelta, 0);
      }
    } catch (err) {
      console.warn('Reader progress sync note:', err);
    }
  };

  const handleSubmitMissingRequest = async (payload: {
    title: string;
    author: string;
    genre: string;
    reason: string;
  }) => {
    if (!isSignedIn) return;
    if (!isCloudVerified) {
      const reqId = sanitizeId(`req_demo_${Date.now()}`);
      setDemoRequests((prev) => [
        {
          id: reqId,
          userId: demoProfile.uid,
          requesterName: effectiveProfile?.displayName || 'Demo Bibliophile',
          title: payload.title.slice(0, 200),
          author: payload.author.slice(0, 140),
          genre: payload.genre.slice(0, 60),
          reason: payload.reason.slice(0, 500),
          status: 'pending',
        },
        ...prev,
      ]);
      showToast('Missing book request submitted to the Admin Acquisitions Queue.');
      return;
    }

    if (!user) return;
    const reqId = sanitizeId(`req_${Date.now()}_${user.uid.slice(0, 6)}`);
    try {
      await setDoc(doc(db, 'missing_requests', reqId), {
        id: reqId,
        userId: user.uid,
        requesterName: (userProfile?.displayName || user.displayName || 'Reader').slice(0, 80),
        title: payload.title.slice(0, 200),
        author: payload.author.slice(0, 140),
        genre: payload.genre.slice(0, 60),
        reason: payload.reason.slice(0, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Missing book request submitted to the Admin Acquisitions Queue.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `missing_requests/${reqId}`);
    }
  };

  // Demo Admin / Staff callbacks
  const handleDemoOrderStatusChange = (orderId: string, status: OrderStatus) => {
    setDemoOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
  };

  const handleDemoApproveRequest = (reqItem: MissingRequestDoc) => {
    const bookId = sanitizeId(`req_${reqItem.title}_${reqItem.author}`.toLowerCase());
    setDemoCatalogOverrides((prev) => ({
      ...prev,
      [bookId]: {
        id: bookId,
        title: reqItem.title,
        author: reqItem.author,
        genre: reqItem.genre || 'Fiction',
        year: new Date().getFullYear(),
        pages: 312,
        price: 21.5,
        rentPrice7: 5.15,
        rentPrice14: 7.75,
        rentPrice30: 10.3,
        stock: 25,
        salesCount: 1,
        quote: `Requested by BOOK VERSE reader ${reqItem.requesterName} and curated into the main archive.`,
        summary: reqItem.reason || `Curated edition of "${reqItem.title}" by ${reqItem.author}.`,
        coverUrl: '',
        isPublicDomain: false,
        hasPremiumEbook: true,
        moods: ['Curated'],
        spineColor: '#263B32',
        accentColor: '#C59B27',
      },
    }));
    setDemoRequests((prev) =>
      prev.map((r) => (r.id === reqItem.id ? { ...r, status: 'approved' } : r)),
    );
  };

  const handleDemoRejectRequest = (reqId: string) => {
    setDemoRequests((prev) =>
      prev.map((r) => (r.id === reqId ? { ...r, status: 'rejected' } : r)),
    );
  };

  const handleDemoRestockBook = (bookId: string, delta: number) => {
    const existing = combinedCatalog.find((b) => b.id === bookId);
    if (!existing) return;
    setDemoCatalogOverrides((prev) => ({
      ...prev,
      [bookId]: { ...existing, stock: Math.round(existing.stock + delta) },
    }));
  };

  const handleDemoGrantRole = (col: 'admins' | 'staff', uid: string) => {
    if (col === 'staff') {
      setDemoStaffUids((prev) => [...prev.filter((s) => s.uid !== uid), { uid, grantedBy: 'demo_admin' }]);
    } else {
      setDemoAdminUids((prev) => [...prev.filter((a) => a.uid !== uid), { uid, grantedBy: 'demo_admin' }]);
    }
  };

  const handleDemoRevokeRole = (col: 'admins' | 'staff', uid: string) => {
    if (col === 'staff') {
      setDemoStaffUids((prev) => prev.filter((s) => s.uid !== uid));
    } else {
      setDemoAdminUids((prev) => prev.filter((a) => a.uid !== uid));
    }
  };

  const handleOpenAuthor = (authorName: string) => {
    setSpotlightAuthor(authorName);
    setRoleView('Customer');
    setActiveSection('author');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentTier = effectiveProfile ? getReaderTier(effectiveProfile.xp) : null;

  const existingBookIds = useMemo(
    () => new Set(effectiveShelfItems.map((s) => s.bookId)),
    [effectiveShelfItems],
  );

  // =========================================================================
  // STAGE 1: FULL-SCREEN LANDING PAGE (FIRST SCREEN)
  // =========================================================================
  if (entryStage === 'landing') {
    return (
      <>
        <LandingPage
          theme={theme}
          onChangeTheme={setTheme}
          onGetStarted={() => setEntryStage('login')}
          onSignInShortcut={() => setEntryStage('login')}
          catalogCount={combinedCatalog.length}
        />
        {toast && (
          <div className="fixed bottom-5 left-5 z-50 rounded-xl bg-[var(--bg-card-solid)] text-[var(--text-primary)] border border-[var(--accent-primary)]/40 px-4 py-3 text-xs shadow-xl max-w-sm">
            {toast}
          </div>
        )}
      </>
    );
  }

  // =========================================================================
  // STAGE 2: DEDICATED LOGIN & PORTAL SELECTION PAGE
  // =========================================================================
  if (entryStage === 'login') {
    return (
      <>
        <LoginPortalPage
          theme={theme}
          onChangeTheme={setTheme}
          selectedRole={portalChoice}
          onSelectRole={setPortalChoice}
          onBackToLanding={() => setEntryStage('landing')}
          onEmailAuth={handleEmailAuth}
          onGoogleSignIn={handleGoogleSignIn}
          onDemoSignIn={handleDemoSignIn}
        />
        {toast && (
          <div className="fixed bottom-5 left-5 z-50 rounded-xl bg-[var(--bg-card-solid)] text-[var(--text-primary)] border border-[var(--accent-primary)]/40 px-4 py-3 text-xs shadow-xl max-w-sm">
            {toast}
          </div>
        )}
      </>
    );
  }

  // =========================================================================
  // STAGE 3 (FULLSCREEN 3D OBSIDIAN VAULT OVERRIDE)
  // =========================================================================
  if (roleView === 'Customer' && activeSection === 'vault3d') {
    return (
      <>
        <ObsidianBookshelf3D
          shelfItems={effectiveShelfItems}
          onOpenReader={(item) => setActiveReaderItem(item)}
          onInspectBook={(book) => setInspectedBook(book)}
          onOpenImportLibrary={() => setImportModalOpen(true)}
          onExitVault={() => setActiveSection('catalog')}
        />
        <PersonalLibraryImportModal
          open={importModalOpen}
          isSignedIn={isSignedIn}
          existingBookIds={existingBookIds}
          onClose={() => setImportModalOpen(false)}
          onImportBooks={handleImportPersonalBooks}
          onRequireSignIn={requireSignIn}
        />
        {activeReaderItem && (
          <FlipBookReader3D
            item={activeReaderItem}
            onClose={() => setActiveReaderItem(null)}
            onProgressUpdate={handleReaderProgress}
          />
        )}
        <BookDetailModal
          book={inspectedBook}
          wishlisted={inspectedBook ? wishlistedIds.has(inspectedBook.id) : false}
          onClose={() => setInspectedBook(null)}
          onAuthorClick={handleOpenAuthor}
          onAddToCart={handleAddToCart}
          onReadFree={handleReadFreePublicDomain}
          onToggleWishlist={handleToggleWishlist}
        />
        {toast && (
          <div className="fixed bottom-5 left-5 z-50 rounded-xl bg-[#18181B] text-[#FAF6EE] border border-[#C59B27]/50 px-4 py-3 text-xs shadow-xl max-w-sm">
            {toast}
          </div>
        )}
      </>
    );
  }

  const displayName =
    effectiveProfile?.displayName ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'Reader';
  const initials = getReaderInitials(displayName);

  // =========================================================================
  // STAGE 3: AUTHENTICATED MAIN APPLICATION
  // =========================================================================
  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col">
      {/* Clean 3-Zone Top Header */}
      <header className="sticky top-0 z-40 bg-[var(--header-bg)] backdrop-blur-md border-b border-[var(--border-subtle)]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: BOOK VERSE Brand */}
          <button
            type="button"
            onClick={() => {
              setRoleView('Customer');
              setActiveSection('catalog');
            }}
            className="flex items-baseline gap-2.5 text-left shrink-0"
          >
            <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              BOOK VERSE
            </span>
          </button>

          {/* Center: 5 Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-6">
            {[
              { id: 'catalog' as const, label: 'Catalog' },
              { id: 'vault3d' as const, label: '3D Shelf' },
              { id: 'stash' as const, label: 'Stash & Orders' },
              { id: 'community' as const, label: 'Community' },
            ].map((item) => {
              const active = roleView === 'Customer' && activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setRoleView('Customer');
                    setActiveSection(item.id);
                  }}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors ${
                    active
                      ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setConciergeOpen(true)}
              className="text-sm font-medium whitespace-nowrap shrink-0 text-[var(--accent-primary)] hover:opacity-80 flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Concierge
            </button>
          </nav>

          {/* Right: Live 3-Theme Switcher Pill + Profile Dropdown (with Log Out) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeSwitcherPill theme={theme} onChange={setTheme} compact />

            {!authReady ? (
              <span className="text-xs text-[var(--text-muted)]">…</span>
            ) : (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((o) => !o)}
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] transition-colors whitespace-nowrap shrink-0"
                >
                  <span className="w-7 h-7 rounded-full bg-[var(--accent-primary)] text-[var(--accent-ink)] text-[11px] font-bold flex items-center justify-center">
                    {initials}
                  </span>
                  <span className="hidden sm:inline text-xs font-medium text-[var(--text-primary)] max-w-[115px] truncate">
                    {displayName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] shadow-2xl p-3 space-y-2.5 z-50 text-xs">
                    <div className="px-2 py-1.5 border-b border-[var(--border-subtle)]">
                      <p className="font-semibold text-[var(--text-primary)] truncate">{displayName}</p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {isCloudVerified
                          ? user?.email || 'Cloud Account'
                          : isDemoMode
                            ? `Demo Session · ${roleView} Portal`
                            : 'Local Session'}
                      </p>
                    </div>

                    {!isCloudVerified && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          handleSignInFromApp();
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-[var(--accent-secondary)] text-white font-semibold hover:opacity-90 flex items-center gap-2"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        Connect Google Cloud Sync
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setEntryStage('login');
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)]/80 font-medium flex items-center gap-2 text-left"
                    >
                      <Shield className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      Switch Portal / Account
                    </button>

                    <button
                      type="button"
                      onClick={handleLogOut}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)] font-semibold flex items-center gap-2 text-left"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Log Out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Workspace Sub-Bar: Role Switcher, Mobile Nav, Reader Level, Missing Request & Live Bag */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/75">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[10px] uppercase tracking-widest text-[var(--text-muted)] mr-1 whitespace-nowrap">
                Workspace:
              </span>
              {(['Customer', 'Admin', 'Staff'] as UserRoleView[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleView(r)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    roleView === r
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]'
                  }`}
                >
                  {r}
                </button>
              ))}

              {/* Compact Mobile Nav Links */}
              <div className="flex md:hidden items-center gap-1 pl-2 ml-2 border-l border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    setRoleView('Customer');
                    setActiveSection('catalog');
                  }}
                  className="px-2 py-1 text-xs font-medium"
                >
                  Catalog
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleView('Customer');
                    setActiveSection('vault3d');
                  }}
                  className="px-2 py-1 text-xs font-medium"
                >
                  3D
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleView('Customer');
                    setActiveSection('stash');
                  }}
                  className="px-2 py-1 text-xs font-medium"
                >
                  Stash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleView('Customer');
                    setActiveSection('community');
                  }}
                  className="px-2 py-1 text-xs font-medium"
                >
                  Lounge
                </button>
                <button
                  type="button"
                  onClick={() => setConciergeOpen(true)}
                  className="px-2 py-1 text-xs font-medium text-[var(--accent-primary)]"
                >
                  AI
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 ml-auto">
              {currentTier && effectiveProfile && (
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--accent-primary)] whitespace-nowrap">
                  <UserCheck className="w-3.5 h-3.5" />
                  {currentTier.title} ·{' '}
                  <span className="font-mono tabular-nums">{effectiveProfile.xp} XP</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setMissingModalOpen(true)}
                className="px-3 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] text-xs font-medium hover:border-[var(--accent-primary)] flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Request Missing Book
              </button>

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="px-3.5 py-1 rounded-lg bg-[var(--accent-secondary)] text-white text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Bag (<span className="font-mono tabular-nums">{cart.length}</span>)
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {roleView === 'Admin' ? (
          <AdminDashboardView
            isAdmin={effectiveIsAdmin}
            isSignedIn={isSignedIn}
            isDemoMode={isDemoMode}
            catalog={combinedCatalog}
            orders={effectiveOrders}
            missingRequests={effectiveMissingRequests}
            staffUids={isCloudVerified ? staffUids : demoStaffUids}
            adminUids={isCloudVerified ? adminUids : demoAdminUids}
            onSignIn={handleSignInFromApp}
            onDemoOrderStatusChange={handleDemoOrderStatusChange}
            onDemoApproveRequest={handleDemoApproveRequest}
            onDemoRejectRequest={handleDemoRejectRequest}
            onDemoRestockBook={handleDemoRestockBook}
            onDemoGrantRole={handleDemoGrantRole}
            onDemoRevokeRole={handleDemoRevokeRole}
          />
        ) : roleView === 'Staff' ? (
          <StaffPortalView
            isStaff={effectiveIsStaff}
            isAdmin={effectiveIsAdmin}
            isSignedIn={isSignedIn}
            isDemoMode={isDemoMode}
            catalog={combinedCatalog}
            firestoreCatalogIds={firestoreCatalogIds}
            orders={effectiveOrders}
            onSignIn={handleSignInFromApp}
            onDemoAdvanceOrder={handleDemoOrderStatusChange}
            onDemoRestockBook={handleDemoRestockBook}
          />
        ) : activeSection === 'author' && spotlightAuthor ? (
          <AuthorSpotlightView
            authorName={spotlightAuthor}
            books={combinedCatalog.filter((b) => b.author === spotlightAuthor)}
            onBack={() => setActiveSection('catalog')}
            onSelectBook={(b) => setInspectedBook(b)}
            onQuickReadFree={handleReadFreePublicDomain}
            onQuickBuy={(b) => handleAddToCart(b, 'buy', b.price)}
            onToggleWishlist={handleToggleWishlist}
            wishlistedIds={wishlistedIds}
          />
        ) : activeSection === 'stash' ? (
          <OrdersAndStashView
            orders={effectiveOrders}
            shelfItems={effectiveShelfItems}
            onRepurchaseRental={handleRepurchaseRental}
            onOpenReader={(item) => setActiveReaderItem(item)}
            onClaimGutenbergBook={handleClaimGutenbergArchiveBook}
            onOpenVault3D={() => setActiveSection('vault3d')}
          />
        ) : activeSection === 'community' ? (
          <CommunityServerView
            userProfile={effectiveProfile}
            shelfCount={effectiveShelfItems.length}
            catalog={combinedCatalog}
            onAddBookToShelf={(book) => handleReadFreePublicDomain(book)}
            onRequireSignIn={requireSignIn}
          />
        ) : (
          /* Editorial Catalog Storefront */
          <div>
            {/* Editorial Split Hero */}
            <section className="border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]">
              <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-5">
                  <p className="text-xs uppercase tracking-widest text-[var(--accent-primary)] font-semibold">
                    BOOK VERSE Archive & Obsidian Vault · {combinedCatalog.length}+ Curated Editions
                  </p>
                  <h1 className="font-serif text-4xl sm:text-5xl font-semibold leading-[1.08] text-[var(--text-primary)] [text-wrap:balance]">
                    Every cherished volume, from tactile print to a celestial 3D library.
                  </h1>
                  <p className="text-base text-[var(--text-muted)] max-w-2xl leading-relaxed">
                    Buy physical hardcovers, rent for 7–30 days with instant buyout conversion, claim unabridged Project Gutenberg classics, and turn real 3D pages in our Obsidian Reader.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href="#catalog-grid"
                      className="px-5 py-3 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 transition-opacity inline-flex items-center gap-2"
                    >
                      Browse {combinedCatalog.length} Volumes
                      <ArrowRight className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveSection('vault3d')}
                      className="px-5 py-3 rounded-xl bg-[#050507] text-[#C59B27] border border-[#C59B27]/50 text-xs font-semibold hover:bg-[#141418] transition-colors inline-flex items-center gap-2"
                    >
                      <Layers className="w-4 h-4" />
                      Open 3D Obsidian Bookshelf
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportModalOpen(true)}
                      className="px-4 py-3 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] text-xs font-semibold hover:bg-[var(--accent-primary)] hover:text-[var(--accent-ink)] transition-colors inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Add Pre-Owned Books
                    </button>
                    <button
                      type="button"
                      onClick={() => setConciergeOpen(true)}
                      className="px-4 py-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] text-xs font-semibold hover:border-[var(--accent-secondary)] inline-flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4 text-[var(--accent-secondary)]" />
                      Ask AI Mood Concierge
                    </button>
                  </div>

                  {effectiveProfile && (
                    <div className="pt-3">
                      <ReaderFlexCard
                        profile={effectiveProfile}
                        shelfItems={effectiveShelfItems}
                        catalog={combinedCatalog}
                        onOpenImportLibrary={() => setImportModalOpen(true)}
                        onSelectFavoriteBook={handleSelectFavoriteBook}
                      />
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5">
                  <div className="relative aspect-[4/5] rounded-2xl border border-[var(--border-subtle)] overflow-hidden bg-[#121215] shadow-xl">
                    <img
                      src="/src/assets/images/hero_editorial_library_1795746297546.jpg"
                      alt="BOOK VERSE sunlit editorial bookstore interior with curated wooden shelves"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Multi-Faceted Catalog Controls */}
            <section id="catalog-grid" className="max-w-[1280px] mx-auto px-4 sm:px-8 py-10 space-y-6">
              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-5 sm:p-6 space-y-4">
                <div className="flex flex-col lg:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setOpenLibActive(false);
                        setCurrentPage(1);
                      }}
                      placeholder="Search 546+ titles, authors, or famous quotes…"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenLibrarySearch}
                    disabled={openLibLoading || !searchQuery.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-45 flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {openLibLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Globe className="w-4 h-4" />
                    )}
                    Search Open Library
                  </button>

                  {openLibActive && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenLibActive(false);
                        setCurrentPage(1);
                      }}
                      className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-medium hover:bg-[var(--bg-surface)] whitespace-nowrap"
                    >
                      Back to Curated 546+
                    </button>
                  )}
                </div>

                {/* Genre Tabs */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(['All', ...GENRE_CATEGORIES] as const).map((genre) => (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => {
                        setSelectedGenre(genre);
                        setCurrentPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        selectedGenre === genre
                          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-ink)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {genre}
                    </button>
                  ))}
                </div>

                {/* Author, Mood & Format Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Author
                    </label>
                    <select
                      value={selectedAuthor}
                      onChange={(e) => {
                        setSelectedAuthor(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    >
                      <option value="All">All Authors ({topAuthors.length}+ featured)</option>
                      {topAuthors.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Literary Mood
                    </label>
                    <select
                      value={selectedMood}
                      onChange={(e) => {
                        setSelectedMood(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    >
                      <option value="All">All Moods</option>
                      {ALL_MOODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Acquisition Format
                    </label>
                    <select
                      value={selectedFormat}
                      onChange={(e) => {
                        setSelectedFormat(e.target.value as BookFormatFilter);
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    >
                      <option value="All">All Formats</option>
                      <option value="Buy Physical">Buy Physical</option>
                      <option value="Rent 7/14/30 Days">Rent 7/14/30 Days</option>
                      <option value="Free Public Domain E-Book">
                        Free Public Domain E-Book
                      </option>
                      <option value="Premium E-Book">Premium E-Book</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Results Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <p>
                  Showing{' '}
                  <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                    {filteredCatalog.length}
                  </span>{' '}
                  {openLibActive ? 'live Open Library editions' : 'curated volumes'}
                  {selectedGenre !== 'All' ? ` in ${selectedGenre}` : ''}
                </p>
                <p className="font-mono tabular-nums">
                  Page {Math.min(currentPage, totalPages)} of {totalPages}
                </p>
              </div>

              {/* Book Grid */}
              {paginatedBooks.length === 0 ? (
                <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] p-12 text-center">
                  <p className="font-serif text-xl font-semibold mb-2">
                    No volumes matched those exact filters
                  </p>
                  <p className="text-xs text-[var(--text-muted)] mb-4">
                    Try clearing one of the filters, searching Open Library, or requesting a missing edition.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedGenre('All');
                      setSelectedAuthor('All');
                      setSelectedMood('All');
                      setSelectedFormat('All');
                      setOpenLibActive(false);
                    }}
                    className="px-4 py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium"
                  >
                    Reset Catalog Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {paginatedBooks.map((book) => {
                    const isWishlisted = wishlistedIds.has(book.id);
                    return (
                      <article
                        key={book.id}
                        className="rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md flex flex-col justify-between group hover:border-[var(--accent-primary)]/60 transition-colors"
                      >
                        <div>
                          {/* Prominent Iconic Quote Above Cover */}
                          <div className="px-4 py-3 bg-[var(--bg-surface)]/80 border-b border-[var(--border-subtle)] min-h-[68px] flex items-center">
                            <p className="font-serif italic text-xs text-[var(--text-primary)]/85 line-clamp-2 leading-relaxed">
                              “{book.quote}”
                            </p>
                          </div>

                          {/* Authentic Cover */}
                          <div
                            onClick={() => setInspectedBook(book)}
                            className="aspect-[3/4] cursor-pointer overflow-hidden relative"
                          >
                            <BookCover
                              title={book.title}
                              author={book.author}
                              genre={String(book.genre)}
                              year={book.year}
                              coverUrl={book.coverUrl}
                              spineColor={book.spineColor}
                              accentColor={book.accentColor}
                              className="w-full h-full"
                            />
                            <button
                              type="button"
                              aria-label="Toggle wishlist"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleWishlist(book);
                              }}
                              className="absolute top-3 right-3 p-2 rounded-lg bg-[#050507]/80 text-[#FAF6EE] hover:bg-[#050507] transition-colors"
                            >
                              <Heart
                                className={`w-3.5 h-3.5 ${
                                  isWishlisted ? 'fill-[#C59B27] text-[#C59B27]' : ''
                                }`}
                              />
                            </button>
                          </div>

                          {/* Metadata */}
                          <div className="p-4 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--accent-primary)] font-medium">
                              <span>{book.genre}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatPublicationYear(book.year)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{book.pages}p</span>
                            </div>

                            <h3
                              onClick={() => setInspectedBook(book)}
                              className="font-serif text-lg font-semibold text-[var(--text-primary)] leading-snug cursor-pointer hover:text-[var(--accent-primary)] line-clamp-2"
                            >
                              {book.title}
                            </h3>

                            <button
                              type="button"
                              onClick={() => handleOpenAuthor(book.author)}
                              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:underline text-left block truncate max-w-full"
                            >
                              {book.author}
                            </button>

                            <p className="text-xs text-[var(--text-muted)] line-clamp-2 pt-1 leading-relaxed">
                              {book.summary}
                            </p>
                          </div>
                        </div>

                        {/* Format Purchase / Rent / Free E-Book Actions */}
                        <div className="px-4 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-2">
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                            <span className="font-semibold text-[var(--text-primary)]">
                              Buy ${book.price.toFixed(2)}
                            </span>
                            <span className="text-[var(--text-muted)]">
                              Rent from ${book.rentPrice7.toFixed(2)}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleAddToCart(book, 'buy', book.price)}
                              className="py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-[11px] font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-1"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              Buy
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddToCart(book, 'rent14', book.rentPrice14)}
                              className="py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-[11px] font-semibold hover:border-[var(--accent-primary)] flex items-center justify-center gap-1"
                            >
                              <Clock className="w-3 h-3" />
                              Rent 14d
                            </button>
                          </div>

                          {book.isPublicDomain ? (
                            <button
                              type="button"
                              onClick={() => handleReadFreePublicDomain(book)}
                              className="w-full py-2 rounded-lg bg-[var(--accent-primary)]/12 text-[var(--accent-primary)] border border-[var(--accent-primary)]/35 text-[11px] font-semibold hover:bg-[var(--accent-primary)] hover:text-[var(--accent-ink)] transition-colors flex items-center justify-center gap-1.5"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Read Free E-Book
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setInspectedBook(book)}
                              className="w-full py-2 rounded-lg bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-subtle)] text-[11px] font-medium hover:text-[var(--text-primary)] hover:border-[var(--accent-secondary)] transition-colors"
                            >
                              Inspect Edition & 7/30d Plans
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-4">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => {
                      setCurrentPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 420, behavior: 'smooth' });
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-medium disabled:opacity-40 flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>
                  <span className="px-4 py-2 rounded-lg text-xs font-mono tabular-nums bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => {
                      setCurrentPage((p) => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 420, behavior: 'smooth' });
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-medium disabled:opacity-40 flex items-center gap-1"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] py-6 px-4 sm:px-8 mt-12">
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <span className="font-serif font-semibold text-[var(--text-primary)]">BOOK VERSE</span>
            <span aria-hidden="true">·</span>
            <span>Editorial Bookstore, Obsidian 3D Vault & Global Literary Community</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setRoleView('Customer');
                setActiveSection('vault3d');
              }}
              className="hover:text-[var(--text-primary)]"
            >
              3D Shelf
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleView('Customer');
                setActiveSection('stash');
              }}
              className="hover:text-[var(--text-primary)]"
            >
              E-Book Stash
            </button>
            <button
              type="button"
              onClick={() => setConciergeOpen(true)}
              className="hover:text-[var(--text-primary)]"
            >
              Mood Concierge
            </button>
          </div>
        </div>
      </footer>

      {/* Floating AI Mood Concierge Trigger */}
      {!conciergeOpen && (
        <button
          type="button"
          onClick={() => setConciergeOpen(true)}
          className="fixed bottom-5 right-5 z-30 px-4 py-3 rounded-xl bg-[var(--bg-card-solid)] text-[var(--text-primary)] border border-[var(--accent-primary)]/50 shadow-xl hover:border-[var(--accent-primary)] transition-colors flex items-center gap-2 text-xs font-semibold"
        >
          <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
          Mood Concierge
        </button>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-5 z-50 rounded-xl bg-[var(--bg-card-solid)] text-[var(--text-primary)] border border-[var(--accent-primary)]/50 px-4 py-3 text-xs shadow-xl max-w-sm">
          {toast}
        </div>
      )}

      {/* Drawers & Modals */}
      <MoodConciergeDrawer
        catalog={combinedCatalog}
        open={conciergeOpen}
        onClose={() => setConciergeOpen(false)}
        onBuyBook={(b) => handleAddToCart(b, 'buy', b.price)}
        onRentBook={(b) => handleAddToCart(b, 'rent14', b.rentPrice14)}
        onReadFreeBook={handleReadFreePublicDomain}
        onAddWishlist={handleToggleWishlist}
      />

      <CartBagDrawer
        open={cartOpen}
        items={cart}
        defaultAddress={effectiveShippingAddress}
        isSignedIn={isSignedIn}
        onClose={() => setCartOpen(false)}
        onRemoveItem={(idx) => setCart((prev) => prev.filter((_, i) => i !== idx))}
        onCheckout={handleCheckout}
        onRequireSignIn={requireSignIn}
      />

      <MissingBookRequestModal
        open={missingModalOpen}
        isSignedIn={isSignedIn}
        onClose={() => setMissingModalOpen(false)}
        onSubmit={handleSubmitMissingRequest}
        onRequireSignIn={requireSignIn}
      />

      <BookDetailModal
        book={inspectedBook}
        wishlisted={inspectedBook ? wishlistedIds.has(inspectedBook.id) : false}
        onClose={() => setInspectedBook(null)}
        onAuthorClick={handleOpenAuthor}
        onAddToCart={handleAddToCart}
        onReadFree={handleReadFreePublicDomain}
        onToggleWishlist={handleToggleWishlist}
      />

      <PersonalLibraryImportModal
        open={importModalOpen}
        isSignedIn={isSignedIn}
        existingBookIds={existingBookIds}
        onClose={() => setImportModalOpen(false)}
        onImportBooks={handleImportPersonalBooks}
        onRequireSignIn={requireSignIn}
      />

      {activeReaderItem && (
        <FlipBookReader3D
          item={activeReaderItem}
          onClose={() => setActiveReaderItem(null)}
          onProgressUpdate={handleReaderProgress}
        />
      )}
    </div>
  );
}
