export type GenreCategory =
  | 'Fiction'
  | 'Sci-Fi & Fantasy'
  | 'Mystery & Thriller'
  | 'Romance'
  | 'Self-Help & Psychology'
  | 'Business & Finance'
  | 'Philosophy'
  | 'Manga & Graphic Novels'
  | 'History'
  | 'Classics';

export type BookFormatFilter =
  | 'All'
  | 'Buy Physical'
  | 'Rent 7/14/30 Days'
  | 'Free Public Domain E-Book'
  | 'Premium E-Book';

export type UserRoleView = 'Customer' | 'Admin' | 'Staff';

export type ReaderLevelTitle =
  | 'Page Apprentice'
  | 'Chapter Explorer'
  | 'Literary Connoisseur'
  | 'Grand Bibliophile';

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  genre: GenreCategory | string;
  year: number;
  pages: number;
  price: number;
  rentPrice7: number;
  rentPrice14: number;
  rentPrice30: number;
  stock: number;
  salesCount: number;
  quote: string;
  summary: string;
  coverId?: number;
  olid?: string;
  coverUrl: string;
  gutenbergId?: number;
  isPublicDomain: boolean;
  hasPremiumEbook?: boolean;
  moods: string[];
  spineColor: string;
  accentColor: string;
  chaptersPreview?: { title: string; content: string }[];
}

export interface AuthorProfile {
  name: string;
  era: string;
  nationality: string;
  bio: string;
  signatureQuote: string;
  genres: string[];
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  countryTag: string;
  favoriteGenre: string;
  xp: number;
  pagesTurned: number;
  pagesRead?: number;
  booksOwnedCount: number;
  readingCapacity: number;
  favoriteBookId?: string;
  favoriteBookTitle?: string;
  favoriteBookAuthor?: string;
  favoriteBookCover?: string;
  favoriteBookQuote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfoDoc {
  uid: string;
  email: string;
  shippingAddress: string;
  phone: string;
  updatedAt?: unknown;
}

export type ShelfStatus =
  | 'owned'
  | 'rented'
  | 'wishlist'
  | 'ebook_free'
  | 'ebook_premium'
  | 'owned_physical'
  | 'completed'
  | 'currently_reading';

export interface ShelfItemDoc {
  id: string;
  userId: string;
  bookId: string;
  title: string;
  author: string;
  genre: string;
  coverUrl: string;
  quote: string;
  status: ShelfStatus;
  isPreOwned?: boolean;
  rating?: number;
  personalQuote?: string;
  source?: string;
  isbn?: string;
  gutenbergId?: number;
  currentPage: number;
  totalPages: number;
  bookmarks: number[];
  rentalExpiresAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OrderStatus = 'Ordered' | 'Packed' | 'Dispatched' | 'Delivered';

export interface OrderDoc {
  id: string;
  userId: string;
  customerName: string;
  shippingAddress: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  coverUrl: string;
  orderType: 'purchase' | 'rental';
  status: OrderStatus;
  totalAmount: number;
  rentalDays?: number;
  rentalExpiresAt?: string;
  repurchased: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MissingRequestDoc {
  id: string;
  userId: string;
  requesterName: string;
  title: string;
  author: string;
  genre: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CommunityChannel =
  | 'global-lounge'
  | 'sci-fi-fantasy'
  | 'thriller-club'
  | 'classics-and-quotes';

export type ReactionEmojiKey = 'heart' | 'fire' | 'book' | 'mindblown';

export interface CommunityReactionsMap {
  heart: number;
  fire: number;
  book: number;
  mindblown: number;
}

export interface CommunityMessageDoc {
  id: string;
  channel: CommunityChannel;
  userId: string;
  authorName: string;
  countryTag: string;
  countryFlag?: string;
  readerLevel: string;
  text: string;
  replyToId?: string;
  replyToAuthor?: string;
  replyToText?: string;
  recommendedBookId?: string;
  recommendedBookTitle?: string;
  recommendedBookAuthor?: string;
  recommendedBookCover?: string;
  hasFlexCard?: boolean;
  flexTierTitle?: string;
  flexXp?: number;
  flexBooksCount?: number;
  flexPagesRead?: number;
  flexFavBookTitle?: string;
  flexFavBookAuthor?: string;
  flexFavBookCover?: string;
  flexFavBookQuote?: string;
  reactionsCount: number;
  reactions?: CommunityReactionsMap;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityPresenceDoc {
  uid: string;
  displayName: string;
  countryTag: string;
  countryFlag?: string;
  readerLevel?: string;
  channel: CommunityChannel;
  typingChannel: string;
  typingUntilMs: number;
  lastActiveAt?: unknown;
}

export interface CartItem {
  book: BookRecord;
  mode: 'buy' | 'rent7' | 'rent14' | 'rent30' | 'ebook_premium';
  price: number;
}
