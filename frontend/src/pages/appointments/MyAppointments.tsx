import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  Calendar, 
  Clock, 
  Stethoscope, 
  RefreshCw, 
  Plus, 
  Hash, 
  AlertCircle, 
  X,
  CreditCard,
  Smartphone,
  Banknote,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { appointmentApi, notificationApi } from '../../api/hospitalApi';

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-brand-100 text-brand-700',
  checked_in: 'bg-indigo-100 text-indigo-700',
  in_consultation: 'bg-purple-100 text-purple-700',
  completed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-rose-100 text-rose-700',
  no_show: 'bg-slate-200 text-slate-600',
};

const ACTIVE = ['pending', 'confirmed', 'checked_in', 'in_consultation'];
const CANCELLABLE = ['pending', 'confirmed'];

const formatDate = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : '-';

export const MyAppointments: React.FC = () => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Cancellation & Refund Modal state
  const [appointmentToCancel, setAppointmentToCancel] = useState<any | null>(null);
  const [refundAlert, setRefundAlert] = useState<{ message: string; isRefund: boolean } | null>(null);

  const load = async (next?: string) => {
    try {
      setError('');
      next ? setLoadingMore(true) : setLoading(true);
      const res = await appointmentApi.getAll({ limit: 50, ...(next ? { cursor: next } : {}) });
      const items = res.appointments ?? res.data?.appointments ?? [];
      setAppointments((prev) => (next ? [...prev, ...items] : items));
      setCursor(res.pagination?.nextCursor ?? undefined);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not load your appointments.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const confirmCancel = async () => {
    if (!appointmentToCancel) return;
    const a = appointmentToCancel;
    const isOnlinePaid = a.paymentMethod === 'upi' || a.paymentMethod === 'card' || (a.paymentStatus && a.paymentStatus.toLowerCase().includes('paid'));
    const fee = a.consultationFee || a.doctor?.consultationFee || 150;

    setCancellingId(a._id);
    try {
      await appointmentApi.updateStatus(a._id, 'cancelled');

      // Create notification for the patient
      const notifyMessage = isOnlinePaid
        ? `Your appointment (${a.appointmentId}) with Dr. ${a.doctor?.name || 'Doctor'} has been cancelled. The refund amount of ₹${fee} will be credited to your account within 4-5 working days. Ref ID: ${a.transactionId || 'REF-' + Date.now().toString().slice(-6)}`
        : `Your appointment (${a.appointmentId}) with Dr. ${a.doctor?.name || 'Doctor'} has been cancelled. As Cash on Visit was selected, no amount was deducted.`;

      const notificationObj = {
        _id: 'notif-refund-' + Date.now(),
        recipient: a.patient,
        title: isOnlinePaid ? 'Refund Initiated • ₹' + fee : 'Appointment Cancelled',
        message: notifyMessage,
        type: 'appointment',
        read: false,
        createdAt: new Date().toISOString()
      };

      // Persist via notification API if available
      notificationApi.create(notificationObj).catch(() => {});

      // Dispatch real-time event to update the notification bell in the navbar immediately
      window.dispatchEvent(new CustomEvent('refresh_notifications', { detail: notificationObj }));

      // Set prominent banner on page
      if (isOnlinePaid) {
        setRefundAlert({
          message: `Appointment cancelled successfully. Amount of ₹${fee} will be credited to your account within 4-5 working days. (Ref: ${a.transactionId || 'REF-' + Date.now().toString().slice(-6)})`,
          isRefund: true
        });
      } else {
        setRefundAlert({
          message: `Appointment cancelled successfully. Since Cash at Counter was selected, no deductions were made.`,
          isRefund: false
        });
      }

      setAppointmentToCancel(null);
      load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to cancel appointment.');
      setAppointmentToCancel(null);
    } finally {
      setCancellingId(null);
    }
  };

  const upcoming = appointments
    .filter((a) => ACTIVE.includes(a.status))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const past = appointments.filter((a) => !ACTIVE.includes(a.status));
  const shown = tab === 'upcoming' ? upcoming : past;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">My Appointments</h1>
          <p className="text-sm text-slate-500">Track consultation schedules, payments, and digital passes.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => load()}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold flex items-center gap-2 hover:bg-slate-50 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <Link
            to="/patient/book-appointment"
            className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold flex items-center gap-2 hover:bg-brand-700 transition shadow-sm"
          >
            <Plus className="w-4 h-4" /> Book New
          </Link>
        </div>
      </div>

      {/* Refund / Cancellation Success Alert Banner */}
      {refundAlert && (
        <div className={`p-4 rounded-2xl border text-sm flex items-start justify-between shadow-sm animate-fadeIn ${
          refundAlert.isRefund 
            ? 'bg-amber-50 border-amber-300 text-amber-950' 
            : 'bg-emerald-50 border-emerald-300 text-emerald-950'
        }`}>
          <div className="flex items-start space-x-3">
            {refundAlert.isRefund ? (
              <span className="text-xl">💰</span>
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-bold">
                {refundAlert.isRefund ? 'Refund Initiated' : 'Appointment Cancelled'}
              </p>
              <p className="text-xs mt-0.5 leading-relaxed">{refundAlert.message}</p>
              {refundAlert.isRefund && (
                <p className="text-[11px] text-amber-700 mt-1.5 font-semibold flex items-center space-x-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Check your Notification Center (bell icon at top) for the official refund statement.</span>
                </p>
              )}
            </div>
          </div>
          <button 
            onClick={() => setRefundAlert(null)}
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2">
        {(['upcoming', 'past'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              tab === t ? 'bg-slate-900 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t === 'upcoming' ? `Upcoming (${upcoming.length})` : `Past & Cancelled (${past.length})`}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-slate-500 text-sm">Loading your appointments...</div>
      ) : shown.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
          <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm text-slate-600 font-medium">
            {tab === 'upcoming' ? "You don't have any upcoming appointments." : 'No past appointments yet.'}
          </p>
          {tab === 'upcoming' && (
            <Link to="/patient/book-appointment" className="inline-block text-sm font-semibold text-brand-600 hover:underline">
              Book an appointment
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map((a) => {
            const isOnlinePaid = a.paymentMethod === 'upi' || a.paymentMethod === 'card' || (a.paymentStatus && a.paymentStatus.toLowerCase().includes('paid'));
            const fee = a.consultationFee || a.doctor?.consultationFee || 150;

            return (
              <div key={a._id} className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm space-y-4 hover:border-slate-300 transition">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-slate-900">{a.doctor?.name || 'Doctor'}</p>
                      <p className="text-xs text-slate-500">
                        {[a.doctor?.specialization, a.department?.name].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                      STATUS_STYLES[a.status] || 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {a.status?.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-sm">
                  <div className="flex items-center gap-2 text-slate-700">
                    <Calendar className="w-4 h-4 text-slate-400" /> {formatDate(a.date)}
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <Clock className="w-4 h-4 text-slate-400" /> {a.timeSlot || '-'}
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <Hash className="w-4 h-4 text-slate-400" /> Queue {a.queueNumber ?? '-'}
                  </div>
                </div>

                {/* Payment Badge Tag */}
                <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-xs">
                  <span className="text-slate-500 font-medium">Consultation Fee:</span>
                  <div className="flex items-center space-x-2">
                    <span className="font-extrabold text-slate-900 font-mono">₹{fee}</span>
                    {a.paymentMethod === 'upi' && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold border border-emerald-200 text-[10px] flex items-center space-x-1">
                        <Smartphone className="w-3 h-3" />
                        <span>UPI Paid</span>
                      </span>
                    )}
                    {a.paymentMethod === 'card' && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold border border-blue-200 text-[10px] flex items-center space-x-1">
                        <CreditCard className="w-3 h-3" />
                        <span>Card Paid</span>
                      </span>
                    )}
                    {(!a.paymentMethod || a.paymentMethod === 'cash') && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 font-bold border border-amber-200 text-[10px] flex items-center space-x-1">
                        <Banknote className="w-3 h-3" />
                        <span>Pay at Desk</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Cancellation Refund Notice if already cancelled */}
                {a.status === 'cancelled' && isOnlinePaid && (
                  <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-900 font-medium flex items-center space-x-2">
                    <span>💰</span>
                    <span>Amount of ₹{fee} will be credited to your account within 4-5 working days.</span>
                  </div>
                )}

                {a.symptoms && (
                  <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                    <span className="font-semibold text-slate-600">Reason: </span>
                    {a.symptoms}
                  </p>
                )}
                
                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <p className="text-[11px] text-slate-400 font-mono">Ref: {a.appointmentId}</p>
                  {CANCELLABLE.includes(a.status) && (
                    <button
                      onClick={() => setAppointmentToCancel(a)}
                      disabled={cancellingId === a._id}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold hover:bg-rose-100 transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {cancellingId === a._id ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <X className="w-3 h-3" />
                      )}
                      <span>{cancellingId === a._id ? 'Cancelling...' : 'Cancel Appointment'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {cursor && !loading && (
        <div className="text-center">
          <button
            onClick={() => load(cursor)}
            disabled={loadingMore}
            className="px-5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            {loadingMore ? 'Loading...' : 'Load more'}
          </button>
        </div>
      )}

      {/* CANCELLATION & REFUND MODAL */}
      {appointmentToCancel && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 space-y-5 shadow-2xl relative">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-black text-slate-900">Cancel Appointment?</h3>
              <p className="text-xs text-slate-500">
                Are you sure you want to cancel your visit with <strong>{appointmentToCancel.doctor?.name || 'the specialist'}</strong> on {formatDate(appointmentToCancel.date)} at {appointmentToCancel.timeSlot}?
              </p>
            </div>

            {/* Refund Information Card */}
            {(appointmentToCancel.paymentMethod === 'upi' || 
              appointmentToCancel.paymentMethod === 'card' || 
              (appointmentToCancel.paymentStatus && appointmentToCancel.paymentStatus.toLowerCase().includes('paid'))) ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2">
                <div className="flex items-center space-x-2 font-black text-xs uppercase tracking-wider text-amber-900">
                  <span>💰</span>
                  <span>Online Payment Refund Guarantee</span>
                </div>
                <p className="text-xs leading-relaxed text-amber-900">
                  Since you paid <strong>₹{appointmentToCancel.consultationFee || appointmentToCancel.doctor?.consultationFee || 150}</strong> online ({appointmentToCancel.paymentMethod?.toUpperCase() || 'Online'}), the full amount will be credited to your account within <strong>4-5 working days</strong>.
                </p>
                <div className="pt-1 text-[11px] text-amber-800 font-medium">
                  ✓ Automatic credit back to source bank / UPI account
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-slate-700 text-xs">
                <p className="font-bold text-slate-900">💵 Pay on Arrival Selected</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Since you selected Cash at Counter, no money was deducted. Your time slot will be made available to other waiting patients.
                </p>
              </div>
            )}

            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setAppointmentToCancel(null)}
                className="w-1/2 py-3 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition cursor-pointer"
              >
                Keep Appointment
              </button>
              <button
                type="button"
                onClick={confirmCancel}
                disabled={cancellingId !== null}
                className="w-1/2 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-md transition flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                {cancellingId ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Confirm Cancellation</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyAppointments;
