import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Package,
  Plus,
  RefreshCw,
  Shield,
  TrendingDown,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, sanitizeId } from '../lib/firebase';
import type {
  BookRecord,
  MissingRequestDoc,
  OrderDoc,
  OrderStatus,
} from '../types/wtmp';

interface AdminDashboardViewProps {
  isAdmin: boolean;
  isSignedIn: boolean;
  isDemoMode?: boolean;
  catalog: BookRecord[];
  orders: OrderDoc[];
  missingRequests: MissingRequestDoc[];
  staffUids: Array<{ uid: string; grantedBy: string }>;
  adminUids: Array<{ uid: string; grantedBy: string }>;
  onSignIn: () => void;
  onDemoOrderStatusChange?: (orderId: string, status: OrderStatus) => void;
  onDemoApproveRequest?: (reqItem: MissingRequestDoc) => void;
  onDemoRejectRequest?: (reqId: string) => void;
  onDemoRestockBook?: (bookId: string, delta: number) => void;
  onDemoGrantRole?: (col: 'admins' | 'staff', uid: string) => void;
  onDemoRevokeRole?: (col: 'admins' | 'staff', uid: string) => void;
}

const ORDER_STATUSES: OrderStatus[] = ['Ordered', 'Packed', 'Dispatched', 'Delivered'];

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  isAdmin,
  isSignedIn,
  isDemoMode = false,
  catalog,
  orders,
  missingRequests,
  staffUids,
  adminUids,
  onSignIn,
  onDemoOrderStatusChange,
  onDemoApproveRequest,
  onDemoRejectRequest,
  onDemoRestockBook,
  onDemoGrantRole,
  onDemoRevokeRole,
}) => {
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);
  const [restockingBookId, setRestockingBookId] = useState<string | null>(null);
  const [roleUidInput, setRoleUidInput] = useState('');
  const [roleType, setRoleType] = useState<'staff' | 'admin'>('staff');
  const [roleBusy, setRoleBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const canCloudWrite = Boolean(auth.currentUser && auth.currentUser.emailVerified && !isDemoMode);

  const metrics = useMemo(() => {
    const liveRevenue = orders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    const activeRentals = orders.filter((o) => o.orderType === 'rental' && !o.repurchased).length;
    const totalSalesUnits = catalog.reduce((sum, b) => sum + b.salesCount, 0);
    const totalStockUnits = catalog.reduce((sum, b) => sum + b.stock, 0);
    const catalogBaselineRevenue = catalog.reduce((sum, b) => sum + b.salesCount * b.price, 0);
    const turnoverRate = totalStockUnits > 0 ? totalSalesUnits / totalStockUnits : 0;
    const lowStockBooks = catalog.filter((b) => b.stock <= 5);

    const sortedBySales = [...catalog].sort((a, b) => b.salesCount - a.salesCount);
    const mostPurchased = sortedBySales.slice(0, 6);
    const leastPurchased = [...sortedBySales].reverse().slice(0, 6);

    const genreMap = new Map<string, { genre: string; revenue: number; units: number; stock: number }>();
    for (const book of catalog) {
      const prev = genreMap.get(book.genre) ?? { genre: book.genre, revenue: 0, units: 0, stock: 0 };
      prev.revenue += book.salesCount * book.price;
      prev.units += book.salesCount;
      prev.stock += book.stock;
      genreMap.set(book.genre, prev);
    }
    const genreBreakdown = Array.from(genreMap.values()).sort((a, b) => b.revenue - a.revenue);
    const maxGenreRev = Math.max(1, ...genreBreakdown.map((g) => g.revenue));

    return {
      liveRevenue,
      catalogBaselineRevenue,
      activeRentals,
      totalSalesUnits,
      turnoverRate,
      lowStockBooks,
      mostPurchased,
      leastPurchased,
      genreBreakdown,
      maxGenreRev,
    };
  }, [catalog, orders]);

  const handleOrderStatusChange = async (order: OrderDoc, nextStatus: OrderStatus) => {
    if (!isAdmin || order.status === nextStatus) return;
    if (!canCloudWrite) {
      onDemoOrderStatusChange?.(order.id, nextStatus);
      setNotice(`Demo mode: Order #${order.id.slice(-8)} moved to ${nextStatus}.`);
      return;
    }
    setUpdatingOrderId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setNotice(`Order #${order.id.slice(-8)} moved to ${nextStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleApproveMissingRequest = async (reqItem: MissingRequestDoc) => {
    if (!isAdmin) return;
    if (!canCloudWrite) {
      onDemoApproveRequest?.(reqItem);
      setNotice(`Demo mode: "${reqItem.title}" approved and added to session catalog.`);
      return;
    }
    setProcessingReqId(reqItem.id);
    try {
      const bookId = sanitizeId(`req_${reqItem.title}_${reqItem.author}`.toLowerCase());
      await setDoc(doc(db, 'catalog_books', bookId), {
        id: bookId,
        title: reqItem.title.slice(0, 200),
        author: reqItem.author.slice(0, 140),
        genre: reqItem.genre.slice(0, 60),
        year: new Date().getFullYear(),
        pages: 312,
        price: 21.5,
        stock: 25,
        salesCount: 1,
        quote: `Requested by BOOK VERSE reader ${reqItem.requesterName} and curated into the main archive.`,
        summary: reqItem.reason
          ? `${reqItem.reason} Curated via customer request into the live BOOK VERSE catalog.`
          : `Curated edition of "${reqItem.title}" by ${reqItem.author} added via reader request.`,
        coverUrl: '',
        isPublicDomain: false,
        addedBy: auth.currentUser?.uid ?? 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'missing_requests', reqItem.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      setNotice(`"${reqItem.title}" approved and published to live catalog.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `missing_requests/${reqItem.id}`);
    } finally {
      setProcessingReqId(null);
    }
  };

  const handleRejectMissingRequest = async (reqItem: MissingRequestDoc) => {
    if (!isAdmin) return;
    if (!canCloudWrite) {
      onDemoRejectRequest?.(reqItem.id);
      setNotice(`Demo mode: Request for "${reqItem.title}" marked as declined.`);
      return;
    }
    setProcessingReqId(reqItem.id);
    try {
      await updateDoc(doc(db, 'missing_requests', reqItem.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      setNotice(`Request for "${reqItem.title}" marked as declined.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `missing_requests/${reqItem.id}`);
    } finally {
      setProcessingReqId(null);
    }
  };

  const handleRestockBook = async (book: BookRecord) => {
    if (!isAdmin) return;
    if (!canCloudWrite) {
      onDemoRestockBook?.(book.id, 25);
      setNotice(`Demo mode: Restocked "${book.title}" (+25 copies).`);
      return;
    }
    setRestockingBookId(book.id);
    const bookId = sanitizeId(book.id);
    try {
      await setDoc(
        doc(db, 'catalog_books', bookId),
        {
          id: bookId,
          title: book.title.slice(0, 200),
          author: book.author.slice(0, 140),
          genre: String(book.genre).slice(0, 60),
          year: Math.round(book.year),
          pages: Math.max(1, Math.round(book.pages)),
          price: Number(book.price),
          stock: Math.round(book.stock + 25),
          salesCount: Math.round(book.salesCount),
          quote: (book.quote || '').slice(0, 500),
          summary: (book.summary || '').slice(0, 1200),
          coverUrl: (book.coverUrl || '').slice(0, 500),
          gutenbergId: book.gutenbergId ?? 0,
          isPublicDomain: Boolean(book.isPublicDomain),
          addedBy: auth.currentUser?.uid ?? 'admin',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setNotice(`Restocked "${book.title}" (+25 copies in Firestore warehouse).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `catalog_books/${bookId}`);
    } finally {
      setRestockingBookId(null);
    }
  };

  const handleGrantRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUid = sanitizeId(roleUidInput.trim());
    if (!isAdmin || !targetUid || roleBusy) return;
    const colName = roleType === 'admin' ? 'admins' : 'staff';
    if (!canCloudWrite) {
      onDemoGrantRole?.(colName, targetUid);
      setRoleUidInput('');
      setNotice(`Demo mode: Granted ${roleType} access to ${targetUid}.`);
      return;
    }
    setRoleBusy(true);
    try {
      await setDoc(doc(db, colName, targetUid), {
        uid: targetUid,
        role: roleType,
        grantedBy: auth.currentUser?.uid ?? 'admin',
        createdAt: serverTimestamp(),
      });
      setRoleUidInput('');
      setNotice(`Granted ${roleType} access to UID ${targetUid}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${colName}/${targetUid}`);
    } finally {
      setRoleBusy(false);
    }
  };

  const handleRevokeRole = async (colName: 'admins' | 'staff', uid: string) => {
    if (!isAdmin) return;
    if (!canCloudWrite) {
      onDemoRevokeRole?.(colName, uid);
      setNotice(`Demo mode: Revoked ${colName === 'admins' ? 'admin' : 'staff'} access for ${uid}.`);
      return;
    }
    try {
      await deleteDoc(doc(db, colName, uid));
      setNotice(`Revoked ${colName === 'admins' ? 'admin' : 'staff'} access for ${uid}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${uid}`);
    }
  };

  const pendingRequests = missingRequests.filter((r) => r.status === 'pending');

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8 space-y-8 text-[var(--text-primary)]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--accent-primary)] font-semibold mb-1">
            Executive Merchandising & Warehouse Control
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            Admin Command Console
          </h1>
        </div>
        {isDemoMode ? (
          <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--accent-secondary)]/50 px-4 py-2.5 flex items-center gap-3 text-xs [box-shadow:var(--card-shadow)]">
            <Shield className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
            <span>Demo Admin Session active — edits update your local workspace immediately.</span>
          </div>
        ) : !isAdmin ? (
          <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--accent-secondary)]/50 px-4 py-2.5 flex items-center gap-3 text-xs [box-shadow:var(--card-shadow)]">
            <Shield className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
            <span>
              {isSignedIn
                ? 'Signed in as Customer — analytics preview shown; live writes require Admin role.'
                : 'Sign in with an Admin account to manage live orders, stock, and requests.'}
            </span>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3 py-1 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] font-medium whitespace-nowrap"
              >
                Sign In
              </button>
            )}
          </div>
        ) : null}
      </div>

      {notice && (
        <div className="rounded-xl bg-[var(--accent-primary)]/12 border border-[var(--accent-primary)]/35 px-4 py-2.5 text-xs text-[var(--text-primary)] flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-5">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Live Order Revenue</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text-primary)] mt-1">
            ${metrics.liveRevenue.toFixed(2)}
          </p>
          <p className="text-[11px] text-[var(--accent-primary)] mt-1 font-mono tabular-nums">
            {orders.length} active ledger entries
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-5">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Catalog Gross Value</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text-primary)] mt-1">
            ${Math.round(metrics.catalogBaselineRevenue).toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1 font-mono tabular-nums">
            {metrics.totalSalesUnits.toLocaleString()} cumulative units
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-5">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Inventory Turnover</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text-primary)] mt-1">
            {metrics.turnoverRate.toFixed(1)}x
          </p>
          <p className="text-[11px] text-[var(--accent-primary)] mt-1">Sales-to-shelf velocity</p>
        </div>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-5">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Active Rentals</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text-primary)] mt-1">
            {metrics.activeRentals}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">Eligible for buyout conversion</p>
        </div>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-5">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Low-Stock Alerts</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--accent-secondary)] mt-1">
            {metrics.lowStockBooks.length}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">Titles at ≤ 5 copies</p>
        </div>
      </div>

      {/* Revenue Analytics by Category + Turnover */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[var(--accent-primary)] font-semibold">
                Category Revenue & Turnover
              </p>
              <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
                Sales Distribution Across All 10 Genres
              </h2>
            </div>
            <BarChart3 className="w-5 h-5 text-[var(--accent-primary)]" />
          </div>

          <div className="space-y-3">
            {metrics.genreBreakdown.map((g) => {
              const pct = Math.max(4, Math.round((g.revenue / metrics.maxGenreRev) * 100));
              const genreTurnover = g.stock > 0 ? (g.units / g.stock).toFixed(1) : '0.0';
              return (
                <div key={g.genre} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)]">{g.genre}</span>
                    <span className="font-mono tabular-nums text-[var(--text-muted)]">
                      ${Math.round(g.revenue).toLocaleString()} · {genreTurnover}x turn
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent-primary)] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Most vs Least Purchased Rankings */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6 space-y-6">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-[var(--accent-primary)]" />
              <h3 className="font-serif text-lg font-semibold">Most Purchased Titles</h3>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {metrics.mostPurchased.map((b, idx) => (
                <div key={b.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono tabular-nums text-[var(--accent-primary)] mr-2">0{idx + 1}</span>
                    <span className="font-medium text-[var(--text-primary)] truncate">{b.title}</span>
                  </div>
                  <span className="font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                    {b.salesCount} sold
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-2 mb-3">
              <TrendingDown className="w-4 h-4 text-[var(--accent-secondary)]" />
              <h3 className="font-serif text-lg font-semibold">Least Purchased Titles</h3>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {metrics.leastPurchased.map((b, idx) => (
                <div key={b.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono tabular-nums text-[var(--accent-secondary)] mr-2">0{idx + 1}</span>
                    <span className="font-medium text-[var(--text-primary)] truncate">{b.title}</span>
                  </div>
                  <span className="font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                    {b.salesCount} sold
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Customer Orders + Missing Book Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Package className="w-5 h-5 text-[var(--accent-primary)]" />
              <h2 className="font-serif text-xl font-semibold">Live Customer Order Management</h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
              {orders.length} orders
            </span>
          </div>

          {orders.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6">
              {isAdmin
                ? 'No customer orders recorded yet. Orders placed in the storefront appear here immediately.'
                : 'Sign in with an Admin account to inspect all customer orders.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase text-[10px]">
                    <th className="py-2 pr-3">Order</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Title</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2">Stage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-[var(--text-muted)]">
                        #{order.id.slice(-6)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-[var(--text-primary)]">{order.customerName}</p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[160px]">
                          {order.shippingAddress}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 max-w-[180px] truncate">{order.bookTitle}</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">
                        ${order.totalAmount.toFixed(2)}
                      </td>
                      <td className="py-2.5">
                        <select
                          aria-label={`Order status for ${order.bookTitle}`}
                          disabled={!isAdmin || updatingOrderId === order.id}
                          value={order.status}
                          onChange={(e) =>
                            handleOrderStatusChange(order, e.target.value as OrderStatus)
                          }
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] px-2 py-1 text-xs focus:outline-none"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Missing Book Requests Approval Queue */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-xl font-semibold">Missing Book Requests</h2>
            <span className="text-xs font-mono tabular-nums text-[var(--accent-secondary)]">
              {pendingRequests.length} pending
            </span>
          </div>

          {missingRequests.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6">
              No reader book requests submitted yet. Customers can request missing editions from the workspace bar.
            </p>
          ) : (
            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {missingRequests.map((reqItem) => (
                <div
                  key={reqItem.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
                        {reqItem.title}
                      </h4>
                      <p className="text-xs text-[var(--text-muted)]">
                        {reqItem.author} · {reqItem.genre}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                        reqItem.status === 'approved'
                          ? 'border-[var(--accent-primary)]/45 text-[var(--accent-primary)]'
                          : reqItem.status === 'rejected'
                            ? 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                            : 'border-[var(--accent-secondary)]/55 text-[var(--accent-secondary)]'
                      }`}
                    >
                      {reqItem.status}
                    </span>
                  </div>
                  {reqItem.reason && (
                    <p className="text-xs text-[var(--text-muted)] italic">“{reqItem.reason}”</p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      By {reqItem.requesterName}
                    </span>
                    {reqItem.status === 'pending' && isAdmin && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={processingReqId === reqItem.id}
                          onClick={() => handleApproveMissingRequest(reqItem)}
                          className="px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-[11px] font-medium hover:opacity-90 flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          Approve & Publish
                        </button>
                        <button
                          type="button"
                          disabled={processingReqId === reqItem.id}
                          onClick={() => handleRejectMissingRequest(reqItem)}
                          className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] text-[11px] hover:bg-[var(--bg-card)]"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Low Stock Warehouse Alerts + Role Access Assignment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[var(--accent-secondary)]" />
              <h2 className="font-serif text-xl font-semibold">Warehouse Low-Stock Alerts (≤ 5)</h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
              {metrics.lowStockBooks.length} alerts
            </span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] max-h-72 overflow-y-auto">
            {metrics.lowStockBooks.slice(0, 14).map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] truncate">{b.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {b.author} · {b.genre}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono tabular-nums text-[var(--accent-secondary)] font-semibold">
                    {b.stock} left
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={restockingBookId === b.id}
                      onClick={() => handleRestockBook(b)}
                      className="px-3 py-1 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] hover:opacity-90 text-[11px] font-medium flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      +25 Stock
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Staff / Admin Role Access Management */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6">
          <div className="flex items-center gap-2 mb-4">
            <UserPlus className="w-5 h-5 text-[var(--accent-primary)]" />
            <h2 className="font-serif text-xl font-semibold">Staff & Admin Access</h2>
          </div>

          <form onSubmit={handleGrantRole} className="flex flex-wrap gap-2 mb-4">
            <input
              type="text"
              value={roleUidInput}
              onChange={(e) => setRoleUidInput(e.target.value)}
              placeholder="Firebase User UID…"
              disabled={!isAdmin}
              className="flex-1 min-w-[160px] px-3 py-2 text-xs rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
            <select
              value={roleType}
              onChange={(e) => setRoleType(e.target.value as 'staff' | 'admin')}
              disabled={!isAdmin}
              className="px-2.5 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
            >
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={!isAdmin || !roleUidInput.trim() || roleBusy}
              className="px-3.5 py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium hover:opacity-90 disabled:opacity-45 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Grant
            </button>
          </form>

          <div className="space-y-2 text-xs">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Active Staff ({staffUids.length}) & Admins ({adminUids.length + 1})
            </p>
            <div className="rounded-lg border border-[var(--border-subtle)] p-2.5 bg-[var(--bg-surface)] flex items-center justify-between">
              <span className="truncate">vuppulasnehith@gmail.com (Primary Admin)</span>
              <span className="text-[10px] text-[var(--accent-primary)] font-semibold">Root</span>
            </div>
            {staffUids.map((s) => (
              <div
                key={`staff-${s.uid}`}
                className="rounded-lg border border-[var(--border-subtle)] p-2.5 flex items-center justify-between gap-2"
              >
                <span className="font-mono text-[11px] truncate">Staff: {s.uid}</span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleRevokeRole('staff', s.uid)}
                    className="text-[11px] text-[var(--accent-secondary)] hover:underline"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
            {adminUids.map((a) => (
              <div
                key={`admin-${a.uid}`}
                className="rounded-lg border border-[var(--border-subtle)] p-2.5 flex items-center justify-between gap-2"
              >
                <span className="font-mono text-[11px] truncate">Admin: {a.uid}</span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleRevokeRole('admins', a.uid)}
                    className="text-[11px] text-[var(--accent-secondary)] hover:underline"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
