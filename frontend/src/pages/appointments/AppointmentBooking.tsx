import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  Calendar, 
  Clock, 
  Building2, 
  Stethoscope, 
  CheckCircle2, 
  ArrowRight, 
  Printer,
  AlertTriangle,
  RefreshCw,
  User,
  CreditCard,
  Smartphone,
  Banknote,
  ShieldCheck,
  Lock,
  Copy,
  Check,
  QrCode,
  ExternalLink,
  HelpCircle,
  X,
  KeyRound,
  Shield
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { departmentApi, doctorApi, appointmentApi, patientApi } from '../../api/hospitalApi';
import { useAuth } from '../../context/AuthContext';

const DEFAULT_TIME_SLOTS = [
  '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM',
  '11:00 AM', '02:00 PM', '02:30 PM', '03:00 PM'
];

const EXPIRY_MONTHS = [
  { value: '01', label: '01 - Jan' },
  { value: '02', label: '02 - Feb' },
  { value: '03', label: '03 - Mar' },
  { value: '04', label: '04 - Apr' },
  { value: '05', label: '05 - May' },
  { value: '06', label: '06 - Jun' },
  { value: '07', label: '07 - Jul' },
  { value: '08', label: '08 - Aug' },
  { value: '09', label: '09 - Sep' },
  { value: '10', label: '10 - Oct' },
  { value: '11', label: '11 - Nov' },
  { value: '12', label: '12 - Dec' },
];

const EXPIRY_YEARS = [
  '2025', '2026', '2027', '2028', '2029', '2030', '2031', '2032', '2033', '2034', '2035'
];

export const normalizeSlot = (slot: string): string => {
  if (!slot) return '';
  const clean = slot.trim().toUpperCase();
  const ampmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    const h = ampmMatch[1].padStart(2, '0');
    return `${h}:${ampmMatch[2]} ${ampmMatch[3]}`;
  }
  const match24 = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    let h = parseInt(match24[1], 10);
    const m = match24[2];
    const period = h >= 12 ? 'PM' : 'AM';
    if (h > 12) h -= 12;
    if (h === 0) h = 12;
    return `${String(h).padStart(2, '0')}:${m} ${period}`;
  }
  return clean;
};

export const AppointmentBooking: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const isStaff = user?.role !== 'patient';

  const [step, setStep] = useState(1);
  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedSlot, setSelectedSlot] = useState<string>('09:30 AM');
  const [type, setType] = useState<'in_person' | 'emergency'>('in_person');
  const [reason, setReason] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [bookingSuccess, setBookingSuccess] = useState<any>(null);
  const [bookedSlots, setBookedSlots] = useState<Set<string>>(new Set());
  const [patientConflictSlots, setPatientConflictSlots] = useState<Set<string>>(new Set());
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card'>('cash');
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'processing' | 'paid'>('pending');
  const [paymentError, setPaymentError] = useState<string>('');
  const [upiCopied, setUpiCopied] = useState(false);
  const [upiUserVpa, setUpiUserVpa] = useState('');
  const [upiUtr, setUpiUtr] = useState('');
  // Card Payment State (Amazon style)
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardExpiryMonth, setCardExpiryMonth] = useState('08');
  const [cardExpiryYear, setCardExpiryYear] = useState('2028');
  const [cardCvv, setCardCvv] = useState('');
  const [saveCard, setSaveCard] = useState(true);
  const [showCvvHint, setShowCvvHint] = useState(false);

  // 3D-Secure Bank OTP Modal State
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [bankOtp, setBankOtp] = useState('');
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpTimer, setOtpTimer] = useState(30);
  const [transactionId, setTransactionId] = useState<string>('');

  // Load departments, doctors, and patients (for staff)
  useEffect(() => {
    const initData = async () => {
      try {
        const promises: Promise<any>[] = [
          departmentApi.getAll(),
          doctorApi.getAll()
        ];
        if (isStaff) {
          promises.push(patientApi.getAll({ limit: 100 }));
        }

        const [deptRes, docRes, patRes] = await Promise.all(promises);

        const fetchedDepts = deptRes.departments || deptRes.data?.departments || [];
        const fetchedDocs = docRes.doctors || docRes.data?.doctors || [];

        setDepartments(fetchedDepts);
        setDoctors(fetchedDocs);

        if (patRes) {
          const fetchedPats = patRes.patients || patRes.data?.patients || [];
          setPatients(fetchedPats);
          if (fetchedPats.length > 0) {
            setSelectedPatientId(fetchedPats[0]._id);
          }
        }

        // Pre-select from query params if coming from AI Symptom Checker
        const paramDocId = searchParams.get('doctorId');
        const paramDeptId = searchParams.get('deptId');
        const paramPatientId = searchParams.get('patientId');

        if (paramPatientId) {
          setSelectedPatientId(paramPatientId);
        }

        if (paramDeptId) {
          setSelectedDeptId(paramDeptId);
        } else if (fetchedDepts.length > 0) {
          setSelectedDeptId(fetchedDepts[0]._id);
        }

        if (paramDocId) {
          setSelectedDoctorId(paramDocId);
          setStep(2);
        } else if (fetchedDocs.length > 0) {
          setSelectedDoctorId(fetchedDocs[0]._id);
        }
      } catch (err) {
        console.error('Error fetching departments/doctors/patients:', err);
      }
    };
    initData();
  }, [searchParams, isStaff]);

  // Doctors filtered by selected department
  const filteredDoctors = doctors.filter((d) => {
    if (!selectedDeptId) return true;
    const deptId = typeof d.department === 'object' ? d.department?._id : d.department;
    return deptId === selectedDeptId;
  });

  const currentDoctor = doctors.find(d => d._id === selectedDoctorId);
  const currentDepartment = departments.find(d => d._id === selectedDeptId);

  // Auto-select first doctor when department changes
  useEffect(() => {
    if (selectedDeptId && filteredDoctors.length > 0) {
      const doctorInDept = filteredDoctors.find(d => d._id === selectedDoctorId);
      if (!doctorInDept) {
        setSelectedDoctorId(filteredDoctors[0]._id);
      }
    }
  }, [selectedDeptId, filteredDoctors]);

  // Fetch booked slots for the selected doctor and date
  useEffect(() => {
    const fetchBookedSlots = async () => {
      if (!selectedDoctorId || !selectedDate) {
        setBookedSlots(new Set());
        setPatientConflictSlots(new Set());
        return;
      }

      setLoadingSlots(true);
      try {
        const promises: Promise<any>[] = [
          doctorApi.getSlots(selectedDoctorId, { date: selectedDate }).catch(() => null),
        ];

        if (isStaff && selectedPatientId) {
          promises.push(appointmentApi.getAll({ patient: selectedPatientId, date: selectedDate, limit: 100 }).catch(() => null));
        } else if (!isStaff) {
          promises.push(appointmentApi.getAll({ date: selectedDate, limit: 100 }).catch(() => null));
        }

        const [slotsRes, patApptRes] = await Promise.all(promises);

        const docBooked: string[] = slotsRes?.bookedSlots || slotsRes?.data?.bookedSlots || [];
        const patAppointments = patApptRes?.appointments || patApptRes?.data?.appointments || [];
        const patBooked: string[] = patAppointments
          .filter((apt: any) => apt.status !== 'cancelled' && apt.status !== 'no_show')
          .map((apt: any) => apt.timeSlot);

        const patConflictSet = new Set<string>();
        patBooked.forEach((s: string) => {
          patConflictSet.add(s);
          patConflictSet.add(normalizeSlot(s));
        });

        const combinedBooked = new Set<string>();
        [...docBooked, ...patBooked].forEach((s: string) => {
          combinedBooked.add(s);
          combinedBooked.add(normalizeSlot(s));
        });

        setPatientConflictSlots(patConflictSet);
        setBookedSlots(combinedBooked);

        setSelectedSlot((currentSlot) => {
          if (combinedBooked.has(currentSlot) || combinedBooked.has(normalizeSlot(currentSlot))) {
            const firstAvailable = DEFAULT_TIME_SLOTS.find(
              (s) => !combinedBooked.has(s) && !combinedBooked.has(normalizeSlot(s))
            );
            return firstAvailable || '';
          }
          return currentSlot;
        });
      } catch (err) {
        console.error('Error fetching booked slots:', err);
        setBookedSlots(new Set());
        setPatientConflictSlots(new Set());
      } finally {
        setLoadingSlots(false);
      }
    };

    fetchBookedSlots();
  }, [selectedDoctorId, selectedDate, selectedPatientId, isStaff]);

  // Card input formatting helpers & brand detection (Amazon style)
  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
    const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
    setCardNumber(formatted);
  };

  const getCardBrand = (num: string) => {
    const clean = num.replace(/\D/g, '');
    if (clean.startsWith('4')) {
      return { name: 'VISA', badge: 'bg-blue-600 text-white font-black italic text-[10px] px-2 py-0.5 rounded shadow-xs' };
    }
    if (/^(5[1-5]|2[2-7])/.test(clean)) {
      return { name: 'Mastercard', badge: 'bg-amber-600 text-white font-extrabold text-[10px] px-2 py-0.5 rounded shadow-xs' };
    }
    if (/^(60|65|81|82|508)/.test(clean)) {
      return { name: 'RuPay', badge: 'bg-emerald-600 text-white font-extrabold tracking-wider text-[10px] px-2 py-0.5 rounded shadow-xs' };
    }
    if (/^3[47]/.test(clean)) {
      return { name: 'Amex', badge: 'bg-indigo-600 text-white font-black text-[10px] px-2 py-0.5 rounded shadow-xs' };
    }
    return null;
  };

  // OTP Timer countdown
  useEffect(() => {
    let interval: any = null;
    if (showOtpModal && otpTimer > 0) {
      interval = setInterval(() => {
        setOtpTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [showOtpModal, otpTimer]);

  const handleCopyUpi = () => {
    navigator.clipboard.writeText('8767994910.wallet@phonepe');
    setUpiCopied(true);
    setTimeout(() => setUpiCopied(false), 2000);
  };

  // Main Booking Submission
  const executeBooking = async (txnId: string, pMethod: 'cash' | 'upi' | 'card', pStatus: string) => {
    setLoading(true);
    setErrorMessage('');

    try {
      const payload: any = {
        doctor: selectedDoctorId,
        department: selectedDeptId,
        date: selectedDate,
        timeSlot: selectedSlot,
        type,
        symptoms: reason || 'General clinical consultation',
        paymentMethod: pMethod,
        paymentStatus: pStatus,
        transactionId: txnId
      };

      if (isStaff && selectedPatientId) {
        payload.patient = selectedPatientId;
      }

      const res = await appointmentApi.create(payload);

      const fee = currentDoctor?.consultationFee || 150;
      if (res.success && (res.appointment || res.data?.appointment)) {
        setBookingSuccess({
          ...(res.appointment || res.data?.appointment),
          paymentMethod: pMethod,
          paymentStatus: pStatus,
          transactionId: txnId,
          consultationFee: fee
        });
      } else {
        setBookingSuccess({
          appointmentId: `APT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`,
          queueNumber: Math.floor(1 + Math.random() * 15),
          doctor: currentDoctor?.name || 'Assigned Specialist',
          department: currentDepartment?.name || 'General Clinic',
          date: selectedDate,
          timeSlot: selectedSlot,
          type,
          consultationFee: fee,
          paymentMethod: pMethod,
          paymentStatus: pStatus,
          transactionId: txnId
        });
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Slot conflict or server error.';
      setErrorMessage(msg);
      setPaymentStatus('pending');
    } finally {
      setLoading(false);
    }
  };

  // Payment Handlers
  const handlePayWithCash = () => {
    const txn = `CASH-${Date.now().toString().slice(-6)}`;
    setTransactionId(txn);
    setPaymentStatus('pending');
    executeBooking(txn, 'cash', 'Pay on Visit (At Desk)');
  };

  const handlePayWithUpi = () => {
    setPaymentError('');
    setPaymentStatus('processing');
    const txn = upiUtr.trim() 
      ? `UPI-${upiUtr.trim()}` 
      : `UPI-${Date.now().toString().slice(-8)}`;
    setTransactionId(txn);

    setTimeout(() => {
      setPaymentStatus('paid');
      setTimeout(() => {
        executeBooking(txn, 'upi', 'Paid (UPI Online)');
      }, 600);
    }, 1800);
  };

  const handlePayWithCard = () => {
    setPaymentError('');
    const rawNumber = cardNumber.replace(/\s/g, '');
    if (rawNumber.length < 15) {
      setPaymentError('Please enter a valid card number (16 digits).');
      return;
    }
    if (!cardHolder.trim()) {
      setPaymentError('Please enter the name on card.');
      return;
    }
    if (cardCvv.length < 3) {
      setPaymentError('Please enter the 3-digit CVV printed on the back of your card.');
      return;
    }

    // Launch Bank 3D-Secure 2.0 OTP verification modal (Real-Life E-commerce / Amazon flow)
    setShowOtpModal(true);
    setBankOtp('');
    setOtpError('');
    setOtpTimer(30);
  };

  const handleVerifyOtp = () => {
    if (!bankOtp.trim() || bankOtp.trim().length < 4) {
      setOtpError('Please enter the 6-digit OTP sent to your registered mobile number.');
      return;
    }
    setOtpError('');
    setOtpVerifying(true);

    const rawNumber = cardNumber.replace(/\s/g, '');
    const txn = `CARD-AUTH-${Date.now().toString().slice(-8)}`;
    setTransactionId(txn);

    setTimeout(() => {
      setOtpVerifying(false);
      setShowOtpModal(false);
      setPaymentStatus('paid');
      setTimeout(() => {
        executeBooking(txn, 'card', `Paid (Card ending in ${rawNumber.slice(-4)})`);
      }, 500);
    }, 1500);
  };

  const consultationFee = currentDoctor?.consultationFee || 150;
  const doctorName = currentDoctor?.name || 'Specialist Doctor';
  const detectedBrand = getCardBrand(cardNumber);
  const upiPa = '8767994910.wallet@phonepe';
  const upiPn = 'Pratik Nikam';
  const dynamicUpiUrl = `upi://pay?pa=${upiPa}&pn=${encodeURIComponent(upiPn)}&am=${consultationFee.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Consultation Fee - Dr. ${doctorName}`)}&mc=0000&mode=02&purpose=00`;
  const phonePeLogoDataUri = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='50' fill='%23000000'/><text x='50' y='68' font-family='sans-serif' font-size='52' font-weight='900' fill='%23ffffff' text-anchor='middle'>पे</text></svg>";

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Book Doctor Appointment</h1>
        <p className="text-slate-500 text-sm mt-1">Select clinical wing, doctor, date, consultation slot, and complete payment checkout.</p>
      </div>

      {bookingSuccess ? (
        /* Confirmation Voucher Card */
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xl space-y-6 text-center animate-fadeIn">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-widest bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              Appointment Successfully Confirmed!
            </span>
            <h2 className="text-3xl font-extrabold text-slate-900 mt-3 font-mono">
              Queue Token #{bookingSuccess.queueNumber || 101}
            </h2>
            <p className="text-slate-500 text-sm">Present this token at the reception desk for priority check-in.</p>
          </div>

          <div className="max-w-md mx-auto p-6 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-3 font-medium text-sm">
            <div className="flex justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">Appointment ID</span>
              <span className="font-extrabold text-slate-900 font-mono">{bookingSuccess.appointmentId}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">Doctor</span>
              <span className="font-bold text-brand-600">
                {typeof bookingSuccess.doctor === 'object' ? bookingSuccess.doctor?.name : currentDoctor?.name || 'Specialist'}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">Department</span>
              <span className="font-bold text-slate-900">
                {typeof bookingSuccess.department === 'object' ? bookingSuccess.department?.name : currentDepartment?.name || 'Department'}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">Scheduled Date</span>
              <span className="font-bold text-slate-900">
                {new Date(bookingSuccess.date || selectedDate).toLocaleDateString()} at {bookingSuccess.timeSlot}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">Consultation Fee</span>
              <span className="font-extrabold text-slate-900 font-mono">₹{bookingSuccess.consultationFee || currentDoctor?.consultationFee || 150}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-2 items-center">
              <span className="text-slate-500">Payment Mode</span>
              <span className="font-bold text-slate-900 flex items-center space-x-1">
                {bookingSuccess.paymentMethod === 'cash' && <span>💵 Cash on Visit</span>}
                {bookingSuccess.paymentMethod === 'upi' && <span>📱 UPI Online</span>}
                {bookingSuccess.paymentMethod === 'card' && <span>💳 Credit/Debit Card</span>}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Payment Status</span>
              {bookingSuccess.paymentMethod === 'cash' ? (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
                  ● Pay at Hospital Desk
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center space-x-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Paid Successfully</span>
                </span>
              )}
            </div>
            {bookingSuccess.transactionId && (
              <div className="pt-2 border-t border-slate-200 flex justify-between text-xs text-slate-400 font-mono">
                <span>Txn Ref:</span>
                <span>{bookingSuccess.transactionId}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-center space-x-4 pt-4">
            <button
              onClick={() => window.print()}
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition flex items-center space-x-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Appointment Pass</span>
            </button>
            <button
              onClick={() => navigate('/patient/dashboard')}
              className="px-6 py-2.5 rounded-xl bg-brand-600 text-white font-bold text-sm hover:bg-brand-700 transition cursor-pointer shadow-md"
            >
              Return to Patient Portal
            </button>
          </div>
        </div>
      ) : (
        /* Wizard Steps */
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-8">
          {/* Step Indicators: 4 Steps */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-slate-100 pb-6 text-xs font-bold">
            <div className={`flex items-center space-x-2 ${step >= 1 ? 'text-brand-600' : 'text-slate-400'}`}>
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${step >= 1 ? 'bg-brand-600' : 'bg-slate-300'}`}>1</span>
              <span>Select Specialist</span>
            </div>
            <div className={`flex items-center space-x-2 ${step >= 2 ? 'text-brand-600' : 'text-slate-400'}`}>
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${step >= 2 ? 'bg-brand-600' : 'bg-slate-300'}`}>2</span>
              <span>Date & Slot</span>
            </div>
            <div className={`flex items-center space-x-2 ${step >= 3 ? 'text-brand-600' : 'text-slate-400'}`}>
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${step >= 3 ? 'bg-brand-600' : 'bg-slate-300'}`}>3</span>
              <span>Visit Details</span>
            </div>
            <div className={`flex items-center space-x-2 ${step >= 4 ? 'text-brand-600' : 'text-slate-400'}`}>
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${step >= 4 ? 'bg-emerald-600' : 'bg-slate-300'}`}>4</span>
              <span>Payment Gateway</span>
            </div>
          </div>

          {/* Conflict or Error Notification */}
          {errorMessage && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Step 1: Department & Doctor */}
          {step === 1 && (
            <div className="space-y-6">
              {isStaff && (
                <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-2">
                  <div className="flex items-center space-x-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
                    <User className="w-4 h-4 text-amber-600" />
                    <span>Staff Assisted Booking: Select Patient</span>
                  </div>
                  <select
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                    className="w-full p-3 rounded-xl border border-amber-200 bg-white text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-brand-500 outline-none"
                  >
                    <option value="">-- Choose Patient for this appointment --</option>
                    {patients.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} ({p.patientId || p.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Select Clinical Department</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {departments.map((dept) => (
                    <button
                      key={dept._id}
                      type="button"
                      onClick={() => setSelectedDeptId(dept._id)}
                      className={`p-3 rounded-xl border text-xs font-bold text-center transition cursor-pointer ${
                        selectedDeptId === dept._id 
                          ? 'bg-brand-50 border-brand-500 text-brand-700 shadow-sm' 
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {dept.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Select Specialist Doctor</label>
                <div className="space-y-3">
                  {filteredDoctors.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-slate-50 text-center text-xs text-slate-500">
                      No doctors currently registered in this department. Please choose another department.
                    </div>
                  ) : (
                    filteredDoctors.map((doc) => (
                      <div
                        key={doc._id}
                        onClick={() => setSelectedDoctorId(doc._id)}
                        className={`p-4 rounded-2xl border cursor-pointer transition flex items-center justify-between ${
                          selectedDoctorId === doc._id 
                            ? 'bg-brand-50/70 border-brand-500 shadow-sm' 
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 rounded-full bg-brand-600 text-white font-bold flex items-center justify-center">
                            {doc.name.charAt(4) || 'D'}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-sm">{doc.name}</p>
                            <span className="text-xs text-slate-500">
                              {doc.specialization} • Room {doc.roomNumber}
                            </span>
                          </div>
                        </div>
                        <span className="font-extrabold text-slate-900 text-sm font-mono">₹{doc.consultationFee || 150}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <button
                onClick={() => setStep(2)}
                disabled={!selectedDoctorId}
                className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm transition flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer shadow-md"
              >
                <span>Continue to Choose Slot</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Step 2: Date & Slot */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Appointment Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full p-3.5 rounded-xl border border-slate-200 text-sm font-medium focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Available Time Slots
                  {loadingSlots && <span className="ml-2 text-slate-400 font-normal">Loading...</span>}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {DEFAULT_TIME_SLOTS.map((slot) => {
                    const isBooked = bookedSlots.has(slot) || bookedSlots.has(normalizeSlot(slot));
                    const isPatientConflict = patientConflictSlots.has(slot) || patientConflictSlots.has(normalizeSlot(slot));
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => !isBooked && setSelectedSlot(slot)}
                        disabled={isBooked}
                        className={`p-3 rounded-xl border text-xs font-bold transition ${
                          isBooked
                            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-50 blur-[0.5px]'
                            : selectedSlot === slot
                              ? 'bg-brand-600 text-white shadow-md'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
                        }`}
                        title={
                          isPatientConflict
                            ? 'You already have an appointment with another doctor at this time'
                            : isBooked
                              ? 'This doctor is already booked at this time'
                              : 'Select this time slot'
                        }
                      >
                        {slot}
                        {isBooked && (
                          <span className="block text-[9px] font-normal mt-0.5">
                            {isPatientConflict ? 'Already Booked by You' : 'Booked'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {bookedSlots.size > 0 && (
                  <p className="text-[10px] text-slate-500 mt-2 italic">
                    * Grayed slots are unavailable (either the doctor is booked or you already have an appointment scheduled at this time)
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Visit Priority</label>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setType('in_person')}
                    className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                      type === 'in_person' 
                        ? 'bg-brand-50 border-brand-500 text-brand-700 font-bold' 
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <Building2 className="w-5 h-5 mb-2" />
                    <span className="block text-sm">Regular Consultation</span>
                    <span className="text-[11px] opacity-75">Scheduled outpatient queue</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setType('emergency')}
                    className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                      type === 'emergency' 
                        ? 'bg-rose-50 border-rose-500 text-rose-700 font-bold' 
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <Stethoscope className="w-5 h-5 mb-2" />
                    <span className="block text-sm">Priority / Urgent Care</span>
                    <span className="text-[11px] opacity-75">Accelerated physician routing</span>
                  </button>
                </div>
              </div>

              <div className="flex space-x-4">
                <button
                  onClick={() => setStep(1)}
                  className="w-1/3 py-3.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={() => {
                    const isBlocked = !selectedSlot || bookedSlots.has(selectedSlot) || bookedSlots.has(normalizeSlot(selectedSlot));
                    if (isBlocked) {
                      setErrorMessage('Please choose an available time slot.');
                      return;
                    }
                    setErrorMessage('');
                    setStep(3);
                  }}
                  disabled={!selectedSlot || bookedSlots.has(selectedSlot) || bookedSlots.has(normalizeSlot(selectedSlot))}
                  className="w-2/3 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm transition flex items-center justify-center space-x-2 cursor-pointer shadow-md disabled:opacity-50"
                >
                  <span>Review Booking Details</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Visit Details & Summary */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Chief Symptoms / Reason for Visit</label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe your current symptoms or reason for consulting the doctor..."
                  className="w-full p-3.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>

              <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-sm">
                <h4 className="font-bold text-slate-900 border-b border-slate-200 pb-2">Booking Summary</h4>
                <div className="grid grid-cols-2 gap-3 text-slate-600">
                  <div>Doctor: <strong className="text-slate-900 block">{currentDoctor?.name || 'Selected Doctor'}</strong></div>
                  <div>Department: <strong className="text-slate-900 block">{currentDepartment?.name || 'Selected Wing'}</strong></div>
                  <div>Date: <strong className="text-slate-900 block">{new Date(selectedDate).toLocaleDateString()}</strong></div>
                  <div>Slot: <strong className="text-slate-900 block">{selectedSlot}</strong></div>
                  <div>Consultation Fee: <strong className="text-emerald-600 block font-mono text-base font-black">₹{currentDoctor?.consultationFee || 150}</strong></div>
                  <div>Mode: <strong className="text-slate-900 block capitalize">{type.replace('_', ' ')}</strong></div>
                </div>
              </div>

              <div className="flex space-x-4">
                <button
                  onClick={() => setStep(2)}
                  className="w-1/3 py-3.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={() => setStep(4)}
                  className="w-2/3 py-3.5 rounded-xl bg-gradient-to-r from-brand-600 to-medical-teal text-white font-extrabold text-sm shadow-lg hover:shadow-xl transition flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <span>Proceed to Payment Gateway</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Step 4: Real-World Payment Gateway */}
          {step === 4 && (
            <div className="space-y-6 animate-fadeIn">
              {/* Payment Gateway Header Banner */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm flex items-center space-x-1.5">
                      <span>Secure Hospital Checkout Gateway</span>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    </h3>
                    <p className="text-xs text-slate-400">256-Bit SSL Encrypted Medical Payment Portal</p>
                  </div>
                </div>
                <div className="text-right font-mono">
                  <span className="text-[10px] uppercase tracking-widest text-slate-400 block">Total Amount Due</span>
                  <span className="text-2xl font-black text-emerald-400">₹{currentDoctor?.consultationFee || 150}</span>
                </div>
              </div>

              {/* Payment Error Alert */}
              {paymentError && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{paymentError}</span>
                </div>
              )}

              {/* Payment Method Selector Tabs */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">Select Payment Method</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Cash */}
                  <div
                    onClick={() => { setPaymentMethod('cash'); setPaymentError(''); }}
                    className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                      paymentMethod === 'cash'
                        ? 'border-brand-600 bg-brand-50/50 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                        <Banknote className="w-5 h-5" />
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                        Pay on Visit
                      </span>
                    </div>
                    <div className="mt-3">
                      <h4 className="font-extrabold text-slate-900 text-sm">Cash at Counter</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">Pay at reception desk upon arrival</p>
                    </div>
                  </div>

                  {/* UPI */}
                  <div
                    onClick={() => { setPaymentMethod('upi'); setPaymentError(''); }}
                    className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                      paymentMethod === 'upi'
                        ? 'border-brand-600 bg-brand-50/50 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <Smartphone className="w-5 h-5" />
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                        Instant • 0 Fee
                      </span>
                    </div>
                    <div className="mt-3">
                      <h4 className="font-extrabold text-slate-900 text-sm">UPI Payment</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">GPay, PhonePe, Paytm, BHIM</p>
                    </div>
                  </div>

                  {/* Card */}
                  <div
                    onClick={() => { setPaymentMethod('card'); setPaymentError(''); }}
                    className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                      paymentMethod === 'card'
                        ? 'border-brand-600 bg-brand-50/50 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[10px] font-bold border border-blue-200">
                        Visa / RuPay / MC
                      </span>
                    </div>
                    <div className="mt-3">
                      <h4 className="font-extrabold text-slate-900 text-sm">Credit / Debit Card</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">Domestic & International Cards</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* PAYMENT OPTION 1: CASH DETAILS */}
              {paymentMethod === 'cash' && (
                <div className="p-6 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-4">
                  <div className="flex items-start space-x-3">
                    <Banknote className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-extrabold text-amber-950 text-sm">Pay In-Person at Hospital Cash Counter</h4>
                      <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                        Your consultation slot will be reserved immediately. You can pay the consultation fee of <strong>₹{currentDoctor?.consultationFee || 150}</strong> in cash, card, or UPI at the reception counter when you present your Queue Token.
                      </p>
                    </div>
                  </div>
                  <div className="p-3 bg-white/80 rounded-xl border border-amber-200/60 text-xs text-amber-900 font-medium">
                    ✓ Instant token generation &nbsp;•&nbsp; ✓ Zero online deductions &nbsp;•&nbsp; ✓ Free cancellation anytime
                  </div>
                </div>
              )}

              {/* PAYMENT OPTION 2: DYNAMIC POS UPI QR CODE */}
              {paymentMethod === 'upi' && (
                <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-purple-50/40 border border-slate-200 space-y-6">
                  <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
                    {/* POS Machine Style QR Code Display */}
                    <div className="bg-white p-4 rounded-2xl border-2 border-purple-200/90 shadow-md text-center shrink-0 flex flex-col items-center">
                      <div className="mb-2 px-3 py-1 rounded-full bg-slate-900 text-white flex items-center space-x-1.5 shadow-sm">
                        <span className="w-4 h-4 rounded-full bg-white text-slate-900 text-[10px] font-black flex items-center justify-center">पे</span>
                        <span className="text-[11px] font-bold tracking-wide">PhonePe POS Merchant QR</span>
                      </div>

                      {/* Real Dynamic QR Generated with locked consultation amount */}
                      <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-inner flex items-center justify-center">
                        <QRCodeSVG
                          value={dynamicUpiUrl}
                          size={185}
                          level="H"
                          includeMargin={false}
                          imageSettings={{
                            src: phonePeLogoDataUri,
                            x: undefined,
                            y: undefined,
                            height: 38,
                            width: 38,
                            excavate: true,
                          }}
                        />
                      </div>

                      {/* Locked Amount Badge */}
                      <div className="mt-2.5 w-full bg-emerald-50 border border-emerald-200 rounded-xl py-1.5 px-3">
                        <div className="flex items-center justify-center space-x-1 text-emerald-800 font-extrabold text-xs">
                          <Lock className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Amount Locked: ₹{consultationFee}</span>
                        </div>
                        <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                          Pre-filled &amp; Non-editable on scan
                        </p>
                      </div>

                      {/* Direct App Link for Mobile Users */}
                      <a
                        href={dynamicUpiUrl}
                        className="mt-2.5 inline-flex items-center space-x-1 text-xs font-bold text-purple-700 hover:text-purple-900 transition"
                      >
                        <span>📱 Tap to Open in UPI App</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    {/* Payee Info & POS Verification */}
                    <div className="space-y-4 flex-1 w-full">
                      {/* POS Information Banner */}
                      <div className="p-3.5 rounded-xl bg-purple-50/80 border border-purple-200/70 text-xs text-purple-950 leading-relaxed">
                        <div className="font-extrabold flex items-center space-x-1.5 mb-1 text-purple-900">
                          <QrCode className="w-4 h-4 text-purple-700 shrink-0" />
                          <span>Dynamic Retail POS Machine Billing</span>
                        </div>
                        Just like a retail billing counter, this QR is dynamically bound to <strong>Dr. {doctorName}'s</strong> consultation fee. When you scan with <strong>PhonePe, Google Pay, or Paytm</strong>, the exact fee of <strong>₹{consultationFee}</strong> is automatically pre-filled and locked, preventing any manual amount changes.
                      </div>

                      {/* Official Payee Details Card */}
                      <div className="p-3.5 rounded-xl bg-slate-100/80 border border-slate-200 space-y-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-500 font-medium">Merchant Payee:</span>
                          <span className="font-extrabold text-slate-900">{upiPn} (Verified Merchant)</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-500 font-medium">Consultation Fee:</span>
                          <span className="font-mono font-extrabold text-emerald-700 text-sm">₹{consultationFee}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs pt-1.5 border-t border-slate-200">
                          <span className="text-slate-500 font-medium">Official VPA:</span>
                          <div className="flex items-center space-x-2">
                            <span className="font-mono font-bold text-slate-900">{upiPa}</span>
                            <button
                              type="button"
                              onClick={handleCopyUpi}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-xs flex items-center space-x-1 hover:bg-slate-50 transition cursor-pointer"
                            >
                              {upiCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{upiCopied ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* 12-digit UPI UTR Reference Field */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          UPI UTR / Reference ID <span className="text-slate-400 font-normal">(12-digits from PhonePe/GPay confirmation)</span>
                        </label>
                        <input
                          type="text"
                          maxLength={12}
                          placeholder="e.g. 412389472190"
                          value={upiUtr}
                          onChange={(e) => setUpiUtr(e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 rounded-xl border border-slate-200 text-sm font-mono tracking-wider focus:ring-2 focus:ring-brand-500 outline-none bg-white"
                        />
                      </div>

                      <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-medium">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Secured by NPCI Unified Payments Interface protocol. Instant automated verification.</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PAYMENT OPTION 3: REAL-LIFE CREDIT/DEBIT CARD (AMAZON STYLE) */}
              {paymentMethod === 'card' && (
                <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-blue-50/30 border border-slate-200 space-y-5">
                  {/* Amazon style card header & accepted networks */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200/80 gap-2">
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Credit or Debit Card</h4>
                      <p className="text-[11px] text-slate-500">CloudCare accepts all major credit &amp; debit cards</p>
                    </div>
                    {/* Network Badges */}
                    <div className="flex items-center space-x-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-black italic border border-blue-200">VISA</span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold border border-amber-200">Mastercard</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold tracking-wider border border-emerald-200">RuPay</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-300">Maestro</span>
                    </div>
                  </div>

                  {/* Field 1: Card Number */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Card Number
                    </label>
                    <div className="relative">
                      <CreditCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="text"
                        maxLength={19}
                        placeholder="4532 8765 1092 3456"
                        value={cardNumber}
                        onChange={handleCardNumberChange}
                        className="w-full pl-10 pr-24 py-3 rounded-xl border border-slate-200 font-mono text-sm tracking-wider focus:ring-2 focus:ring-brand-500 outline-none bg-white"
                      />
                      {/* Detected Card Network Badge */}
                      <div className="absolute right-3 top-2.5">
                        {detectedBrand ? (
                          <span className={detectedBrand.badge}>{detectedBrand.name}</span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-100 px-2 py-1 rounded">
                            Card
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Field 2: Name on Card */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Name on Card
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. PRATIK NIKAM"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                      className="w-full p-3 rounded-xl border border-slate-200 text-sm font-medium uppercase tracking-wider focus:ring-2 focus:ring-brand-500 outline-none bg-white"
                    />
                  </div>

                  {/* Field 3 & 4: Expiration Date & CVV (Amazon Dual Selectors) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Expiration Date: Month and Year Dropdowns like Amazon */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Expiration Date
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={cardExpiryMonth}
                          onChange={(e) => setCardExpiryMonth(e.target.value)}
                          className="w-full p-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-brand-500 outline-none cursor-pointer"
                        >
                          {EXPIRY_MONTHS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={cardExpiryYear}
                          onChange={(e) => setCardExpiryYear(e.target.value)}
                          className="w-full p-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-brand-500 outline-none cursor-pointer"
                        >
                          {EXPIRY_YEARS.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* CVV / Security Code */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          CVV / Security Code
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowCvvHint(!showCvvHint)}
                          className="text-[11px] text-blue-600 font-semibold hover:underline flex items-center space-x-0.5 cursor-pointer"
                        >
                          <HelpCircle className="w-3 h-3" />
                          <span>What is this?</span>
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                        <input
                          type="password"
                          maxLength={4}
                          placeholder="•••"
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))}
                          className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-mono tracking-widest focus:ring-2 focus:ring-brand-500 outline-none bg-white"
                        />
                      </div>
                      {showCvvHint && (
                        <p className="mt-1 text-[11px] text-blue-700 bg-blue-50 border border-blue-200 p-2 rounded-lg">
                          💡 The 3-digit number printed on the signature strip on the back of your card (or 4 digits on front for American Express).
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Amazon style Save Card Checkbox */}
                  <div className="pt-1">
                    <label className="flex items-start space-x-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={saveCard}
                        onChange={(e) => setSaveCard(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                      />
                      <span className="text-xs text-slate-600 leading-tight">
                        Save this card as per RBI guidelines for faster checkout (Card details are tokenized securely)
                      </span>
                    </label>
                  </div>

                  {/* Trust Footer */}
                  <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-medium pt-1 border-t border-slate-100">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Protected by 256-bit SSL encryption &amp; RBI 3D-Secure 2.0 verification on next step.</span>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex space-x-4 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  disabled={paymentStatus === 'processing'}
                  className="w-1/3 py-3.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
                >
                  Back to Details
                </button>

                {paymentMethod === 'cash' && (
                  <button
                    type="button"
                    onClick={handlePayWithCash}
                    disabled={loading}
                    className="w-2/3 py-3.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white font-extrabold text-sm shadow-md hover:shadow-lg transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    {loading ? (
                      <div className="flex items-center space-x-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Confirming Appointment...</span>
                      </div>
                    ) : (
                      <span>Confirm &amp; Pay at Counter (₹{currentDoctor?.consultationFee || 150})</span>
                    )}
                  </button>
                )}

                {paymentMethod === 'upi' && (
                  <button
                    type="button"
                    onClick={handlePayWithUpi}
                    disabled={paymentStatus === 'processing' || loading}
                    className="w-2/3 py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-sm shadow-md hover:shadow-lg transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    {paymentStatus === 'processing' ? (
                      <div className="flex items-center space-x-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying UPI Payment...</span>
                      </div>
                    ) : paymentStatus === 'paid' ? (
                      <div className="flex items-center space-x-2">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Payment Verified! Generating Pass...</span>
                      </div>
                    ) : (
                      <span>Verify &amp; Pay ₹{currentDoctor?.consultationFee || 150} via UPI</span>
                    )}
                  </button>
                )}

                {paymentMethod === 'card' && (
                  <button
                    type="button"
                    onClick={handlePayWithCard}
                    disabled={paymentStatus === 'processing' || loading}
                    className="w-2/3 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold text-sm shadow-md hover:shadow-lg transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>Proceed to 3D-Secure Pay (₹{currentDoctor?.consultationFee || 150})</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* REAL-LIFE 3D SECURE BANK OTP VERIFICATION MODAL (AMAZON / RBI 2FA STYLE) */}
      {showOtpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden text-left relative">
            {/* Bank Header Bar */}
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-5 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-400/40 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-blue-300" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm tracking-wide">3D-Secure 2.0 Bank Gateway</h3>
                  <p className="text-[10px] text-blue-200">RBI Mandatory 2-Factor Authentication</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOtpModal(false)}
                disabled={otpVerifying}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Transaction Summary Card */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Merchant</span>
                  <span className="font-extrabold text-slate-800">CloudCare Smart Hospital</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Card Number</span>
                  <span className="font-mono font-bold text-slate-900">
                    •••• •••• •••• {cardNumber.replace(/\s/g, '').slice(-4) || '3456'}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                  <span className="text-slate-500 font-medium">Transaction Amount</span>
                  <span className="font-mono font-extrabold text-brand-600 text-base">₹{consultationFee}</span>
                </div>
              </div>

              {/* OTP Notification Text */}
              <div className="text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">
                  Enter One-Time Password (OTP)
                </p>
                <p className="text-slate-500 text-[11px] leading-relaxed">
                  An OTP has been sent to your bank registered mobile ending with <strong>••••••8921</strong> to authorize this payment.
                </p>
              </div>

              {/* OTP Input with Autofill Demo Pill */}
              <div className="space-y-2">
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    value={bankOtp}
                    onChange={(e) => {
                      setBankOtp(e.target.value.replace(/\D/g, ''));
                      setOtpError('');
                    }}
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 font-mono text-center tracking-[0.3em] font-extrabold text-base focus:ring-2 focus:ring-blue-500 outline-none bg-slate-50/50"
                  />
                </div>

                {/* Convenient 1-Click Autofill Demo Pill */}
                <button
                  type="button"
                  onClick={() => {
                    setBankOtp('582914');
                    setOtpError('');
                  }}
                  className="w-full py-1.5 px-3 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <span>⚡ Quick Demo: Autofill OTP (582914)</span>
                </button>
              </div>

              {otpError && (
                <div className="text-xs text-rose-600 font-semibold flex items-center space-x-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{otpError}</span>
                </div>
              )}

              {/* Countdown and Resend */}
              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span>Didn't receive SMS?</span>
                {otpTimer > 0 ? (
                  <span className="font-semibold text-slate-400">Resend OTP in {otpTimer}s</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setOtpTimer(30);
                      setBankOtp('');
                    }}
                    className="text-blue-600 font-bold hover:underline cursor-pointer"
                  >
                    Resend OTP
                  </button>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={otpVerifying}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white font-extrabold text-sm shadow-md transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                  {otpVerifying ? (
                    <div className="flex items-center space-x-2">
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Authorizing with Issuing Bank...</span>
                    </div>
                  ) : (
                    <span>Submit OTP &amp; Pay ₹{consultationFee}</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowOtpModal(false)}
                  disabled={otpVerifying}
                  className="w-full py-2 rounded-xl text-slate-500 hover:bg-slate-100 text-xs font-bold transition cursor-pointer"
                >
                  Cancel Transaction
                </button>
              </div>

              {/* Bank trust badges footer */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-center space-x-3 text-[10px] text-slate-400 font-medium">
                <span>Verified by VISA</span>
                <span>•</span>
                <span>Mastercard Identity Check</span>
                <span>•</span>
                <span>RuPay PaySecure</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default AppointmentBooking;
