import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookPlus,
  CornerUpLeft,
  Crown,
  Globe,
  Hash,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  BookRecord,
  CommunityChannel,
  CommunityMessageDoc,
  CommunityPresenceDoc,
  CommunityReactionsMap,
  ReactionEmojiKey,
  UserProfileDoc,
} from '../types/wtmp';
import { getReaderTier } from '../lib/readerLevel';
import { BookCover } from './BookCover';

interface CommunityServerViewProps {
  userProfile: UserProfileDoc | null;
  shelfCount: number;
  catalog: BookRecord[];
  onAddBookToShelf: (book: BookRecord) => void;
  onRequireSignIn: () => void;
}

const CHANNELS: Array<{ id: CommunityChannel; label: string; topic: string }> = [
  {
    id: 'global-lounge',
    label: 'global-lounge',
    topic: 'International reading check-ins, late-night tea, and favorite pages',
  },
  {
    id: 'sci-fi-fantasy',
    label: 'sci-fi-fantasy',
    topic: 'Hard magic systems, orbital epics, and speculative worlds',
  },
  {
    id: 'thriller-club',
    label: 'thriller-club',
    topic: 'Locked-room mysteries, unreliable narrators, and Nordic noir',
  },
  {
    id: 'classics-and-quotes',
    label: 'classics-and-quotes',
    topic: 'Unforgettable epigraphs, Project Gutenberg finds, and close reading',
  },
];

const COUNTRY_OPTIONS: Array<{ tag: string; flag: string }> = [
  { tag: 'London, UK', flag: '🇬🇧' },
  { tag: 'New York, US', flag: '🇺🇸' },
  { tag: 'Tokyo, JP', flag: '🇯🇵' },
  { tag: 'Hyderabad, IN', flag: '🇮🇳' },
  { tag: 'Paris, FR', flag: '🇫🇷' },
  { tag: 'Seoul, KR', flag: '🇰🇷' },
  { tag: 'Berlin, DE', flag: '🇩🇪' },
  { tag: 'Toronto, CA', flag: '🇨🇦' },
  { tag: 'Global', flag: '🌍' },
];

const EMOJI_REACTIONS: Array<{ key: ReactionEmojiKey; glyph: string; label: string }> = [
  { key: 'heart', glyph: '❤️', label: 'Love' },
  { key: 'fire', glyph: '🔥', label: 'Fire' },
  { key: 'book', glyph: '📚', label: 'Book' },
  { key: 'mindblown', glyph: '🤯', label: 'Mind-blown' },
];

const DEMO_SEED_MESSAGES: Record<CommunityChannel, CommunityMessageDoc[]> = {
  'global-lounge': [
    {
      id: 'demo_msg_1',
      channel: 'global-lounge',
      userId: 'demo_peer_kenji',
      authorName: 'Kenji Sato',
      countryTag: 'Tokyo, JP',
      countryFlag: '🇯🇵',
      readerLevel: 'Tier III · Literary Connoisseur',
      text: 'Just finished reading two chapters in the BOOK VERSE 3D Flip-Book Reader over matcha. What is everyone reading tonight?',
      reactionsCount: 5,
      reactions: { heart: 2, fire: 1, book: 2, mindblown: 0 },
    },
    {
      id: 'demo_msg_2',
      channel: 'global-lounge',
      userId: 'demo_peer_clara',
      authorName: 'Clara Vance',
      countryTag: 'London, UK',
      countryFlag: '🇬🇧',
      readerLevel: 'Tier IV · Grand Bibliophile',
      text: 'Re-reading Dune before logging my physical shelf collection! Here is a standout recommendation if you love sweeping worldbuilding:',
      recommendedBookId: 'wtmp_4_dune_frank_herbert',
      recommendedBookTitle: 'Dune',
      recommendedBookAuthor: 'Frank Herbert',
      recommendedBookCover: '',
      reactionsCount: 8,
      reactions: { heart: 4, fire: 2, book: 1, mindblown: 1 },
    },
  ],
  'sci-fi-fantasy': [
    {
      id: 'demo_msg_sf_1',
      channel: 'sci-fi-fantasy',
      userId: 'demo_peer_amara',
      authorName: 'Amara Okafor',
      countryTag: 'Toronto, CA',
      countryFlag: '🇨🇦',
      readerLevel: 'Tier III · Literary Connoisseur',
      text: 'Project Hail Mary remains unbeatable for pacing and science optimism.',
      reactionsCount: 4,
      reactions: { heart: 2, fire: 1, book: 1, mindblown: 0 },
    },
  ],
  'thriller-club': [
    {
      id: 'demo_msg_th_1',
      channel: 'thriller-club',
      userId: 'demo_peer_lukas',
      authorName: 'Lukas Weber',
      countryTag: 'Berlin, DE',
      countryFlag: '🇩🇪',
      readerLevel: 'Tier II · Chapter Explorer',
      text: 'The Silent Patient kept me turning pages past midnight!',
      reactionsCount: 3,
      reactions: { heart: 1, fire: 1, book: 0, mindblown: 1 },
    },
  ],
  'classics-and-quotes': [
    {
      id: 'demo_msg_cl_1',
      channel: 'classics-and-quotes',
      userId: 'demo_peer_elena',
      authorName: 'Elena Moreau',
      countryTag: 'Paris, FR',
      countryFlag: '🇫🇷',
      readerLevel: 'Tier IV · Grand Bibliophile',
      text: '“You have power over your mind—not outside events.” — Marcus Aurelius, Meditations.',
      reactionsCount: 6,
      reactions: { heart: 3, fire: 0, book: 3, mindblown: 0 },
    },
  ],
};

function getFlagForTag(tag?: string): string {
  const match = COUNTRY_OPTIONS.find((c) => c.tag === tag);
  return match?.flag ?? '🌍';
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'R';
}

export const CommunityServerView: React.FC<CommunityServerViewProps> = ({
  userProfile,
  shelfCount,
  catalog,
  onAddBookToShelf,
  onRequireSignIn,
}) => {
  const [activeChannel, setActiveChannel] = useState<CommunityChannel>('global-lounge');
  const [messages, setMessages] = useState<CommunityMessageDoc[]>([]);
  const [demoMessagesByChannel, setDemoMessagesByChannel] =
    useState<Record<CommunityChannel, CommunityMessageDoc[]>>(DEMO_SEED_MESSAGES);
  const [presenceList, setPresenceList] = useState<CommunityPresenceDoc[]>([]);
  const [text, setText] = useState('');
  const [countryTag, setCountryTag] = useState(userProfile?.countryTag || 'London, UK');
  const [replyingTo, setReplyingTo] = useState<CommunityMessageDoc | null>(null);
  const [attachingBook, setAttachingBook] = useState<BookRecord | null>(null);
  const [attachFlexCard, setAttachFlexCard] = useState(false);
  const [bookSearch, setBookSearch] = useState('');
  const [showBookPicker, setShowBookPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const [reactedKeys, setReactedKeys] = useState<Set<string>>(new Set());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingWriteRef = useRef<number>(0);

  const currentUser = auth.currentUser;
  const isFirebaseSignedIn = Boolean(currentUser && currentUser.emailVerified);
  const isDemoMode = !isFirebaseSignedIn && Boolean(userProfile);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!isFirebaseSignedIn) {
      setMessages([]);
      return;
    }

    const path = 'community_messages';
    const q = query(
      collection(db, path),
      where('channel', '==', activeChannel),
      orderBy('createdAt', 'desc'),
      limit(60),
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => d.data() as CommunityMessageDoc).reverse();
        setMessages(rows);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );

    return () => unsub();
  }, [activeChannel, isFirebaseSignedIn]);

  const activeMessages = isFirebaseSignedIn
    ? messages
    : demoMessagesByChannel[activeChannel] ?? [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeMessages.length, activeChannel]);

  useEffect(() => {
    if (!isFirebaseSignedIn) {
      setPresenceList([]);
      return;
    }

    const q = query(
      collection(db, 'community_presence'),
      where('channel', '==', activeChannel),
      limit(40),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPresenceList(snap.docs.map((d) => d.data() as CommunityPresenceDoc));
      },
      (err) => {
        console.warn('Presence listener notice:', err);
      },
    );
    return () => unsub();
  }, [activeChannel, isFirebaseSignedIn]);

  useEffect(() => {
    if (!isFirebaseSignedIn || !auth.currentUser || !userProfile) return;
    const uid = auth.currentUser.uid;
    const tier = getReaderTier(userProfile.xp);

    const writePresence = (typingChannel: string, typingUntilMs: number) => {
      setDoc(
        doc(db, 'community_presence', uid),
        {
          uid,
          displayName: userProfile.displayName.slice(0, 80),
          countryTag: countryTag.slice(0, 40),
          countryFlag: getFlagForTag(countryTag),
          readerLevel: `Tier ${tier.badgeCode} · ${tier.title}`.slice(0, 50),
          channel: activeChannel,
          typingChannel,
          typingUntilMs,
          lastActiveAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(() => {});
    };

    writePresence('', 0);
    const interval = window.setInterval(() => writePresence('', 0), 25000);
    return () => {
      window.clearInterval(interval);
    };
  }, [activeChannel, countryTag, userProfile, isFirebaseSignedIn]);

  const handleComposerChange = (val: string) => {
    setText(val);
    if (!isFirebaseSignedIn || !auth.currentUser || !userProfile) return;
    const uid = auth.currentUser.uid;
    const now = Date.now();
    if (now - lastTypingWriteRef.current > 2200 && val.trim().length > 0) {
      lastTypingWriteRef.current = now;
      const tier = getReaderTier(userProfile.xp);
      setDoc(
        doc(db, 'community_presence', uid),
        {
          uid,
          displayName: userProfile.displayName.slice(0, 80),
          countryTag: countryTag.slice(0, 40),
          countryFlag: getFlagForTag(countryTag),
          readerLevel: `Tier ${tier.badgeCode} · ${tier.title}`.slice(0, 50),
          channel: activeChannel,
          typingChannel: activeChannel,
          typingUntilMs: now + 4500,
          lastActiveAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(() => {});
    }

    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      if (!auth.currentUser || !userProfile) return;
      const tier = getReaderTier(userProfile.xp);
      setDoc(
        doc(db, 'community_presence', auth.currentUser.uid),
        {
          uid: auth.currentUser.uid,
          displayName: userProfile.displayName.slice(0, 80),
          countryTag: countryTag.slice(0, 40),
          countryFlag: getFlagForTag(countryTag),
          readerLevel: `Tier ${tier.badgeCode} · ${tier.title}`.slice(0, 50),
          channel: activeChannel,
          typingChannel: '',
          typingUntilMs: 0,
          lastActiveAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(() => {});
    }, 3200);
  };

  const typingUsers = useMemo(() => {
    return presenceList.filter(
      (p) =>
        p.uid !== currentUser?.uid &&
        p.typingChannel === activeChannel &&
        p.typingUntilMs > nowMs,
    );
  }, [presenceList, activeChannel, currentUser?.uid, nowMs]);

  const onlineMembers = useMemo(() => {
    const map = new Map<string, CommunityPresenceDoc>();
    for (const p of presenceList) {
      map.set(p.uid, p);
    }
    if (userProfile) {
      const uid = currentUser?.uid || userProfile.uid;
      if (!map.has(uid)) {
        const tier = getReaderTier(userProfile.xp);
        map.set(uid, {
          uid,
          displayName: userProfile.displayName,
          countryTag,
          countryFlag: getFlagForTag(countryTag),
          readerLevel: `Tier ${tier.badgeCode} · ${tier.title}`,
          channel: activeChannel,
          typingChannel: '',
          typingUntilMs: 0,
        });
      }
    }
    if (!isFirebaseSignedIn) {
      map.set('demo_peer_kenji', {
        uid: 'demo_peer_kenji',
        displayName: 'Kenji Sato',
        countryTag: 'Tokyo, JP',
        countryFlag: '🇯🇵',
        readerLevel: 'Tier III · Literary Connoisseur',
        channel: activeChannel,
        typingChannel: '',
        typingUntilMs: 0,
      });
      map.set('demo_peer_clara', {
        uid: 'demo_peer_clara',
        displayName: 'Clara Vance',
        countryTag: 'London, UK',
        countryFlag: '🇬🇧',
        readerLevel: 'Tier IV · Grand Bibliophile',
        channel: activeChannel,
        typingChannel: '',
        typingUntilMs: 0,
      });
    }
    return Array.from(map.values());
  }, [presenceList, currentUser, userProfile, countryTag, activeChannel, isFirebaseSignedIn]);

  const pickerResults = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    if (!q) return catalog.slice(0, 8);
    return catalog
      .filter(
        (b) =>
          b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [bookSearch, catalog]);

  const postMessage = async (opts?: { forceFlexCard?: boolean; defaultText?: string }) => {
    if (!userProfile) {
      onRequireSignIn();
      return;
    }
    const clean = (text.trim() || opts?.defaultText || '').slice(0, 800);
    if (!clean || sending) return;

    setSending(true);
    const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const tier = getReaderTier(userProfile.xp);
    const includeFlex = Boolean(opts?.forceFlexCard || attachFlexCard);
    const totalPagesRead = (userProfile.pagesRead ?? 0) + userProfile.pagesTurned;

    const baseMsg: CommunityMessageDoc = {
      id,
      channel: activeChannel,
      userId: currentUser?.uid || userProfile.uid,
      authorName: userProfile.displayName.slice(0, 80),
      countryTag: countryTag.slice(0, 40),
      countryFlag: getFlagForTag(countryTag),
      readerLevel: `Tier ${tier.badgeCode} · ${tier.title}`.slice(0, 50),
      text: clean,
      reactionsCount: 0,
      reactions: { heart: 0, fire: 0, book: 0, mindblown: 0 },
      ...(replyingTo
        ? {
            replyToId: replyingTo.id.slice(0, 128),
            replyToAuthor: replyingTo.authorName.slice(0, 80),
            replyToText: replyingTo.text.slice(0, 220),
          }
        : {}),
      ...(attachingBook
        ? {
            recommendedBookId: attachingBook.id.slice(0, 128),
            recommendedBookTitle: attachingBook.title.slice(0, 200),
            recommendedBookAuthor: attachingBook.author.slice(0, 140),
            recommendedBookCover: (attachingBook.coverUrl || '').slice(0, 500),
          }
        : {}),
      ...(includeFlex
        ? {
            hasFlexCard: true,
            flexTierTitle: `Tier ${tier.badgeCode} · ${tier.title}`.slice(0, 60),
            flexXp: Math.round(userProfile.xp),
            flexBooksCount: Math.max(shelfCount, userProfile.booksOwnedCount),
            flexPagesRead: Math.round(totalPagesRead),
            ...(userProfile.favoriteBookTitle
              ? {
                  flexFavBookTitle: userProfile.favoriteBookTitle.slice(0, 200),
                  flexFavBookAuthor: (userProfile.favoriteBookAuthor || '').slice(0, 140),
                  flexFavBookCover: (userProfile.favoriteBookCover || '').slice(0, 500),
                  flexFavBookQuote: (userProfile.favoriteBookQuote || '').slice(0, 500),
                }
              : {}),
          }
        : {}),
    };

    if (!isFirebaseSignedIn) {
      setDemoMessagesByChannel((prev) => ({
        ...prev,
        [activeChannel]: [...(prev[activeChannel] ?? []), baseMsg],
      }));
      setText('');
      setReplyingTo(null);
      setAttachingBook(null);
      setAttachFlexCard(false);
      setShowBookPicker(false);
      setSending(false);
      return;
    }

    try {
      await setDoc(doc(db, 'community_messages', id), {
        ...baseMsg,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setText('');
      setReplyingTo(null);
      setAttachingBook(null);
      setAttachFlexCard(false);
      setShowBookPicker(false);

      if (auth.currentUser) {
        setDoc(
          doc(db, 'community_presence', auth.currentUser.uid),
          {
            uid: auth.currentUser.uid,
            displayName: userProfile.displayName.slice(0, 80),
            countryTag: countryTag.slice(0, 40),
            countryFlag: getFlagForTag(countryTag),
            readerLevel: `Tier ${tier.badgeCode} · ${tier.title}`.slice(0, 50),
            channel: activeChannel,
            typingChannel: '',
            typingUntilMs: 0,
            lastActiveAt: serverTimestamp(),
          },
          { merge: true },
        ).catch(() => {});
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `community_messages/${id}`);
    } finally {
      setSending(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    postMessage();
  };

  const handleEmojiReact = async (msg: CommunityMessageDoc, emojiKey: ReactionEmojiKey) => {
    if (!userProfile) {
      onRequireSignIn();
      return;
    }

    const token = `${msg.id}::${emojiKey}`;
    const alreadyReacted = reactedKeys.has(token);
    const baseReactions: CommunityReactionsMap = msg.reactions ?? {
      heart: msg.reactionsCount || 0,
      fire: 0,
      book: 0,
      mindblown: 0,
    };

    const nextDelta = alreadyReacted ? -1 : 1;
    const nextMap: CommunityReactionsMap = {
      ...baseReactions,
      [emojiKey]: Math.max(0, (baseReactions[emojiKey] ?? 0) + nextDelta),
    };
    const nextTotal = Math.max(0, (msg.reactionsCount || 0) + nextDelta);

    setReactedKeys((prev) => {
      const copy = new Set(prev);
      if (alreadyReacted) copy.delete(token);
      else copy.add(token);
      return copy;
    });

    if (!isFirebaseSignedIn) {
      setDemoMessagesByChannel((prev) => ({
        ...prev,
        [activeChannel]: (prev[activeChannel] ?? []).map((m) =>
          m.id === msg.id ? { ...m, reactions: nextMap, reactionsCount: nextTotal } : m,
        ),
      }));
      return;
    }

    try {
      await updateDoc(doc(db, 'community_messages', msg.id), {
        reactions: nextMap,
        reactionsCount: nextTotal,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `community_messages/${msg.id}`);
    }
  };

  const currentMeta = CHANNELS.find((c) => c.id === activeChannel)!;
  const selfUid = currentUser?.uid || userProfile?.uid;

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--accent-primary)] font-semibold mb-1">
            BOOK VERSE Live Global Community Server
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            BOOK VERSE Reading Group Chat
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
          {isDemoMode && (
            <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]">
              Demo Lounge Preview
            </span>
          )}
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>Locale:</span>
            <select
              value={countryTag}
              onChange={(e) => setCountryTag(e.target.value)}
              className="rounded-lg bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] text-[var(--text-primary)] px-2.5 py-1.5 text-xs focus:outline-none"
            >
              {COUNTRY_OPTIONS.map((opt) => (
                <option key={opt.tag} value={opt.tag}>
                  {opt.flag} {opt.tag}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!userProfile ? (
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] p-10 text-center max-w-xl mx-auto my-10">
          <Sparkles className="w-6 h-6 text-[var(--accent-secondary)] mx-auto mb-3" />
          <h2 className="font-serif text-2xl font-semibold mb-2">
            Sign In to Join BOOK VERSE Channels
          </h2>
          <p className="text-sm text-[var(--text-muted)] mb-6">
            Chat in real time with avatars, typing indicators, threaded replies, emoji reactions, shared Reader Flex Cards, and one-click Book Recommendation Cards.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="px-6 py-3 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            Sign in with Google to Enter Group Chat
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-card)] [box-shadow:var(--card-shadow)] backdrop-blur-md min-h-[660px]">
          {/* Left Sidebar: Channels + Live Online Members */}
          <aside className="border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-6">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-3 px-2">
                Reading Channels
              </p>
              <nav className="space-y-1">
                {CHANNELS.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveChannel(ch.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors ${
                      activeChannel === ch.id
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-card)]'
                    }`}
                  >
                    <Hash className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span className="truncate">{ch.label}</span>
                  </button>
                ))}
              </nav>

              {/* Online Members Roster */}
              <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
                <div className="flex items-center justify-between px-2 mb-3">
                  <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    Online in #{currentMeta.label}
                  </p>
                  <span className="font-mono tabular-nums text-[11px] text-[var(--accent-primary)] font-semibold">
                    {onlineMembers.length}
                  </span>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto px-1">
                  {onlineMembers.map((member) => (
                    <div
                      key={member.uid}
                      className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--bg-card-solid)] border border-[var(--border-subtle)]"
                    >
                      <div className="w-7 h-7 rounded-md bg-[var(--accent-primary)] text-[var(--accent-ink)] text-[11px] font-semibold flex items-center justify-center shrink-0">
                        {getInitials(member.displayName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {member.countryFlag || getFlagForTag(member.countryTag)} {member.displayName}
                        </p>
                        <p className="text-[10px] text-[var(--accent-secondary)] truncate">
                          {member.readerLevel || 'Reader'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-subtle)] px-1">
              <button
                type="button"
                onClick={() =>
                  postMessage({
                    forceFlexCard: true,
                    defaultText: `Sharing my live BOOK VERSE Reader Flex Card in #${currentMeta.label}!`,
                  })
                }
                disabled={sending}
                className="w-full py-2.5 px-3 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5 transition-opacity"
              >
                <Award className="w-3.5 h-3.5" />
                Share My Flex Card in Chat
              </button>
            </div>
          </aside>

          {/* Center Chat Feed & Composer */}
          <div className="flex flex-col h-[680px]">
            {/* Channel Header */}
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 bg-[var(--bg-card-solid)]">
              <div>
                <h2 className="font-serif text-lg font-semibold flex items-center gap-1.5">
                  <Hash className="w-4 h-4 text-[var(--accent-primary)]" />
                  {currentMeta.label}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">{currentMeta.topic}</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                {activeMessages.length} messages
              </span>
            </div>

            {/* Messages Stream (Left / Right Chat Bubbles) */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 bg-[var(--bg-primary)]/60">
              {activeMessages.length === 0 ? (
                <div className="text-center py-20 text-sm text-[var(--text-muted)]">
                  No messages in #{currentMeta.label} yet — say hello or share your Reader Flex Card below.
                </div>
              ) : (
                activeMessages.map((msg) => {
                  const isSelf = msg.userId === selfUid;
                  const matchedBook = msg.recommendedBookId
                    ? catalog.find((b) => b.id === msg.recommendedBookId)
                    : undefined;
                  const flag = msg.countryFlag || getFlagForTag(msg.countryTag);
                  const reactionCounts: CommunityReactionsMap = msg.reactions ?? {
                    heart: msg.reactionsCount || 0,
                    fire: 0,
                    book: 0,
                    mindblown: 0,
                  };

                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2.5 ${
                        isSelf ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0 border ${
                          isSelf
                            ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] border-[var(--accent-primary)]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        {getInitials(msg.authorName)}
                      </div>

                      <div
                        className={`max-w-[84%] sm:max-w-[74%] rounded-2xl border p-4 space-y-2.5 ${
                          isSelf
                            ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] border-[var(--accent-primary)]'
                            : 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">
                              {flag} {msg.authorName}
                            </span>
                            <span aria-hidden="true" className="opacity-50">·</span>
                            <span className={isSelf ? 'opacity-90' : 'text-[var(--accent-primary)] font-medium'}>
                              {msg.countryTag}
                            </span>
                            {msg.readerLevel && (
                              <>
                                <span aria-hidden="true" className="opacity-50">·</span>
                                <span className={isSelf ? 'opacity-85' : 'text-[var(--accent-secondary)] font-medium'}>
                                  {msg.readerLevel}
                                </span>
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setReplyingTo(msg)}
                            className={`inline-flex items-center gap-1 text-[11px] hover:underline ${
                              isSelf ? 'opacity-85 hover:opacity-100' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <CornerUpLeft className="w-3 h-3" />
                            Reply
                          </button>
                        </div>

                        {msg.replyToAuthor && msg.replyToText && (
                          <div
                            className={`rounded-lg px-3 py-2 text-xs border ${
                              isSelf
                                ? 'bg-black/15 border-white/20'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                            }`}
                          >
                            <p className="font-semibold text-[11px] mb-0.5">
                              Replying to {msg.replyToAuthor}
                            </p>
                            <p className="line-clamp-2 italic">{msg.replyToText}</p>
                          </div>
                        )}

                        <p className="text-sm leading-relaxed break-words">{msg.text}</p>

                        {msg.hasFlexCard && (
                          <div className="rounded-xl bg-[#141216] text-[#FAF6EE] border border-[#C59B27]/50 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-[#C59B27]">
                                  BOOK VERSE Flex Card
                                </p>
                                <p className="font-serif text-base font-semibold">
                                  {msg.flexTierTitle || msg.readerLevel}
                                </p>
                              </div>
                              <Award className="w-5 h-5 text-[#C59B27] shrink-0" />
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs font-mono tabular-nums">
                              <div>
                                <span className="block text-[10px] text-[#FAF6EE]/55">XP</span>
                                {(msg.flexXp ?? 0).toLocaleString()}
                              </div>
                              <div>
                                <span className="block text-[10px] text-[#FAF6EE]/55">BOOKS</span>
                                {msg.flexBooksCount ?? 0}
                              </div>
                              <div>
                                <span className="block text-[10px] text-[#FAF6EE]/55">PAGES</span>
                                {(msg.flexPagesRead ?? 0).toLocaleString()}
                              </div>
                            </div>
                            {msg.flexFavBookTitle && (
                              <div className="pt-2 border-t border-white/10 flex items-center gap-3">
                                <div className="w-10 h-14 shrink-0 border border-[#C59B27]/40 overflow-hidden">
                                  <BookCover
                                    title={msg.flexFavBookTitle}
                                    author={msg.flexFavBookAuthor || ''}
                                    genre="Favorite"
                                    coverUrl={msg.flexFavBookCover}
                                    className="w-full h-full"
                                    lazyResolve={false}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-[10px] uppercase tracking-wider text-[#C59B27] flex items-center gap-1">
                                    <Crown className="w-3 h-3" />
                                    #1 Favorite Book
                                  </p>
                                  <p className="font-serif text-xs font-semibold truncate">
                                    {msg.flexFavBookTitle}
                                  </p>
                                  <p className="text-[11px] text-[#FAF6EE]/70 truncate">
                                    {msg.flexFavBookAuthor}
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {msg.recommendedBookTitle && (
                          <div className="mt-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] p-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-14 shrink-0 overflow-hidden border border-[var(--border-subtle)] rounded-sm">
                                <BookCover
                                  title={msg.recommendedBookTitle}
                                  author={msg.recommendedBookAuthor || ''}
                                  genre="Recommended"
                                  coverUrl={msg.recommendedBookCover}
                                  className="w-full h-full"
                                  lazyResolve={false}
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[10px] uppercase tracking-wider text-[var(--accent-primary)] font-semibold">
                                  Book Recommendation
                                </p>
                                <p className="font-serif text-sm font-semibold truncate">
                                  {msg.recommendedBookTitle}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] truncate">
                                  {msg.recommendedBookAuthor}
                                </p>
                              </div>
                            </div>

                            {matchedBook && (
                              <button
                                type="button"
                                onClick={() => onAddBookToShelf(matchedBook)}
                                className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium hover:opacity-90 flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                              >
                                <BookPlus className="w-3.5 h-3.5" />
                                Add to 3D Shelf
                              </button>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {EMOJI_REACTIONS.map((em) => {
                            const count = reactionCounts[em.key] ?? 0;
                            const active = reactedKeys.has(`${msg.id}::${em.key}`);
                            return (
                              <button
                                key={em.key}
                                type="button"
                                aria-label={`React with ${em.label}`}
                                onClick={() => handleEmojiReact(msg, em.key)}
                                className={`px-2 py-0.5 rounded-full border text-[11px] font-mono tabular-nums flex items-center gap-1 transition-colors ${
                                  active
                                    ? 'bg-[#C59B27] border-[#C59B27] text-[#1E1B18] font-semibold'
                                    : isSelf
                                      ? 'border-white/25 text-white/90 hover:border-white'
                                      : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--accent-primary)]'
                                }`}
                              >
                                <span>{em.glyph}</span>
                                <span>{count}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {typingUsers.length > 0 && (
              <div className="px-6 py-1.5 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] text-xs text-[var(--accent-primary)] italic">
                {typingUsers.length === 1
                  ? `${typingUsers[0].displayName} is typing…`
                  : `${typingUsers[0].displayName} and ${typingUsers.length - 1} other reader${typingUsers.length > 2 ? 's' : ''} are typing…`}
              </div>
            )}

            {showBookPicker && (
              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-center gap-2 mb-2.5">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={bookSearch}
                    onChange={(e) => setBookSearch(e.target.value)}
                    placeholder="Search a book to attach to your message…"
                    className="flex-1 text-xs bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] text-[var(--text-primary)] px-3 py-1.5 rounded-lg focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowBookPicker(false)}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                  {pickerResults.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setAttachingBook(b);
                        setShowBookPicker(false);
                      }}
                      className="text-left p-2 rounded-lg bg-[var(--bg-card-solid)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs"
                    >
                      <p className="font-serif font-semibold truncate">{b.title}</p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">{b.author}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-card-solid)] space-y-2.5"
            >
              {replyingTo && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs">
                  <span className="truncate">
                    Replying to <strong>{replyingTo.authorName}</strong>: “{replyingTo.text}”
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] underline shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {attachingBook && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent-secondary)]/40 text-xs">
                  <span className="truncate">
                    Book Card: <strong className="font-serif">{attachingBook.title}</strong> by{' '}
                    {attachingBook.author}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachingBook(null)}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] underline shrink-0"
                  >
                    Remove
                  </button>
                </div>
              )}

              {attachFlexCard && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs">
                  <span>BOOK VERSE Flex Card attached to this message</span>
                  <button
                    type="button"
                    onClick={() => setAttachFlexCard(false)}
                    className="underline shrink-0"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBookPicker((s) => !s)}
                  className="px-3 py-2 rounded-lg border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BookPlus className="w-3.5 h-3.5" />
                  Book
                </button>
                <button
                  type="button"
                  onClick={() => setAttachFlexCard((v) => !v)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                    attachFlexCard
                      ? 'bg-[var(--accent-secondary)] border-[var(--accent-secondary)] text-white'
                      : 'border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-secondary)]'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  Flex Card
                </button>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => handleComposerChange(e.target.value)}
                  maxLength={800}
                  placeholder={`Message #${currentMeta.label}…`}
                  className="flex-1 min-w-[180px] text-sm rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] px-3 py-2 focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <button
                  type="submit"
                  disabled={sending || (!text.trim() && !attachFlexCard)}
                  className="px-4 py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium hover:opacity-90 disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
