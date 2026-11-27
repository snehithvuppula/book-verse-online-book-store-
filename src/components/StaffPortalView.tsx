import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  MapPin,
  PackageCheck,
  RefreshCw,
  Shield,
  Truck,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, sanitizeId } from '../lib/firebase';
import type { BookRecord, OrderDoc, OrderStatus } from '../types/wtmp';

interface StaffPortalViewProps {
  isStaff: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  isDemoMode?: boolean;
  catalog: BookRecord[];
  firestoreCatalogIds: Set<string>;
  orders: OrderDoc[];
  onSignIn: () => void;
  onDemoAdvanceOrder?: (orderId: string, status: OrderStatus) => void;
  onDemoRestockBook?: (bookId: string, delta: number) => void;
}

export const StaffPortalView: React.FC<StaffPortalViewProps> = ({
  isStaff,
  isAdmin,
  isSignedIn,
  isDemoMode = false,
  catalog,
  firestoreCatalogIds,
  orders,
  onSignIn,
  onDemoAdvanceOrder,
  onDemoRestockBook,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canCloudWrite = Boolean(auth.currentUser && auth.currentUser.emailVerified && !isDemoMode);

  const queues = useMemo(() => {
    const restockQueue = catalog.filter((b) => b.stock <= 5).slice(0, 18);
    const toPack = orders.filter((o) => o.status === 'Ordered');
    const toDispatch = orders.filter((o) => o.status === 'Packed');
    const inTransit = orders.filter((o) => o.status === 'Dispatched');
    return { restockQueue, toPack, toDispatch, inTransit };
  }, [catalog, orders]);

  const advanceOrder = async (order: OrderDoc, nextStatus: OrderStatus) => {
    if (!isStaff) return;
    if (!canCloudWrite) {
      onDemoAdvanceOrder?.(order.id, nextStatus);
      setNotice(`Demo mode: Order #${order.id.slice(-6)} updated to ${nextStatus}.`);
      return;
    }
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setNotice(`Order #${order.id.slice(-6)} updated to ${nextStatus} — customer tracker synced live.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const restockWarehouseItem = async (book: BookRecord) => {
    if (!isStaff) return;
    if (!canCloudWrite) {
      onDemoRestockBook?.(book.id, 20);
      setNotice(`Demo mode: Added +20 copies to "${book.title}".`);
      return;
    }
    const bookId = sanitizeId(book.id);
    setBusyId(book.id);
    try {
      if (firestoreCatalogIds.has(bookId)) {
        await updateDoc(doc(db, 'catalog_books', bookId), {
          stock: Math.round(book.stock + 20),
          updatedAt: serverTimestamp(),
        });
        setNotice(`Added +20 copies to "${book.title}".`);
      } else if (isAdmin) {
        await setDoc(doc(db, 'catalog_books', bookId), {
          id: bookId,
          title: book.title.slice(0, 200),
          author: book.author.slice(0, 140),
          genre: String(book.genre).slice(0, 60),
          year: Math.round(book.year),
          pages: Math.max(1, Math.round(book.pages)),
          price: Number(book.price),
          stock: Math.round(book.stock + 20),
          salesCount: Math.round(book.salesCount),
          quote: (book.quote || '').slice(0, 500),
          summary: (book.summary || '').slice(0, 1200),
          coverUrl: (book.coverUrl || '').slice(0, 500),
          gutenbergId: book.gutenbergId ?? 0,
          isPublicDomain: Boolean(book.isPublicDomain),
          addedBy: auth.currentUser?.uid ?? 'admin',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setNotice(`Initialized warehouse record and stocked +20 copies for "${book.title}".`);
      } else {
        setNotice(`"${book.title}" is a baseline catalog edition — ask an Admin to initialize its warehouse SKU first.`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `catalog_books/${bookId}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8 space-y-8 text-[var(--text-primary)]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--accent-primary)] font-semibold mb-1">
            Warehouse Fulfillment & Logistics Portal
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            Staff Operations Desk
          </h1>
        </div>

        {isDemoMode ? (
          <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--accent-secondary)]/50 px-4 py-2.5 flex items-center gap-3 text-xs [box-shadow:var(--card-shadow)]">
            <Shield className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
            <span>Demo Staff Session active — pack, dispatch, and restock actions update locally.</span>
          </div>
        ) : !isStaff ? (
          <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--accent-secondary)]/50 px-4 py-2.5 flex items-center gap-3 text-xs [box-shadow:var(--card-shadow)]">
            <Shield className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
            <span>
              {isSignedIn
                ? 'Staff or Admin role required to update warehouse dispatch queues.'
                : 'Sign in with a Staff or Admin account to manage live fulfillment.'}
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
        <div className="rounded-xl bg-[var(--accent-primary)]/12 border border-[var(--accent-primary)]/35 px-4 py-2.5 text-xs text-[var(--text-primary)]">
          {notice}
        </div>
      )}

      {/* Three Real-Time Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Queue 1: Books to Restock */}
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6 flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[var(--accent-secondary)]" />
              <h2 className="font-serif text-lg font-semibold">Books to Restock</h2>
            </div>
            <span className="font-mono tabular-nums text-xs text-[var(--accent-secondary)]">
              {queues.restockQueue.length}
            </span>
          </div>

          <div className="space-y-3 overflow-y-auto max-h-[520px] pr-1">
            {queues.restockQueue.map((book) => (
              <div
                key={book.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <h4 className="font-serif text-sm font-semibold text-[var(--text-primary)] truncate">
                    {book.title}
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{book.author}</p>
                  <p className="text-[11px] font-mono tabular-nums text-[var(--accent-secondary)] mt-1">
                    Remaining: {book.stock} copies
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isStaff || busyId === book.id}
                  onClick={() => restockWarehouseItem(book)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-[11px] font-medium hover:opacity-90 disabled:opacity-40 flex items-center gap-1 shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  +20
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Queue 2: Orders to Pack */}
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6 flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Box className="w-4 h-4 text-[var(--accent-primary)]" />
              <h2 className="font-serif text-lg font-semibold">Orders to Pack</h2>
            </div>
            <span className="font-mono tabular-nums text-xs text-[var(--accent-primary)]">
              {queues.toPack.length}
            </span>
          </div>

          {queues.toPack.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              All incoming customer orders have been packed.
            </p>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[520px] pr-1">
              {queues.toPack.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    <span>#{order.id.slice(-6)}</span>
                    <span>{order.orderType === 'rental' ? `${order.rentalDays}d Rental` : 'Purchase'}</span>
                  </div>
                  <div>
                    <h4 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
                      {order.bookTitle}
                    </h4>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Recipient: {order.customerName}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] flex items-start gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--accent-primary)]" />
                      <span>{order.shippingAddress}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!isStaff || busyId === order.id}
                    onClick={() => advanceOrder(order, 'Packed')}
                    className="w-full py-2 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-medium hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-1.5"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    {busyId === order.id ? 'Updating…' : 'Mark as Packed'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Queue 3: Orders to Dispatch & In-Transit */}
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6 flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[var(--accent-secondary)]" />
              <h2 className="font-serif text-lg font-semibold">Orders to Dispatch</h2>
            </div>
            <span className="font-mono tabular-nums text-xs text-[var(--accent-secondary)]">
              {queues.toDispatch.length + queues.inTransit.length}
            </span>
          </div>

          {queues.toDispatch.length === 0 && queues.inTransit.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              No packed parcels awaiting courier handoff.
            </p>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[520px] pr-1">
              {queues.toDispatch.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-[var(--accent-secondary)]/45 bg-[var(--bg-surface)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--accent-secondary)]">
                    <span>#{order.id.slice(-6)} · Ready for Courier</span>
                    <span>Packed</span>
                  </div>
                  <div>
                    <h4 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
                      {order.bookTitle}
                    </h4>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{order.customerName}</p>
                    <p className="text-[11px] text-[var(--text-muted)] flex items-start gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--accent-secondary)]" />
                      <span>{order.shippingAddress}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!isStaff || busyId === order.id}
                    onClick={() => advanceOrder(order, 'Dispatched')}
                    className="w-full py-2 rounded-lg bg-[var(--accent-secondary)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-1.5"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    {busyId === order.id ? 'Dispatching…' : 'Dispatch to Destination'}
                  </button>
                </div>
              ))}

              {queues.inTransit.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--accent-primary)]">
                    <span>#{order.id.slice(-6)} · In Transit</span>
                    <span>Dispatched</span>
                  </div>
                  <h4 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
                    {order.bookTitle}
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {order.customerName} — {order.shippingAddress}
                  </p>
                  <button
                    type="button"
                    disabled={!isStaff || busyId === order.id}
                    onClick={() => advanceOrder(order, 'Delivered')}
                    className="w-full py-2 rounded-lg border border-[var(--accent-primary)] text-[var(--accent-primary)] text-xs font-medium hover:bg-[var(--accent-primary)] hover:text-[var(--accent-ink)] disabled:opacity-40 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {busyId === order.id ? 'Confirming…' : 'Confirm Delivery'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
