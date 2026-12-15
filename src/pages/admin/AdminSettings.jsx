import React, { useState, useEffect } from 'react';
import { crmFirestore, crmRealtimeDB, db, firebaseConfig } from '../../firebase';
import { collection, doc, onSnapshot, setDoc, deleteDoc, updateDoc, arrayUnion, arrayRemove, getDocs, serverTimestamp } from 'firebase/firestore';
import { ref, onValue } from 'firebase/database';
import { getAuth, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { initializeApp, deleteApp } from 'firebase/app';
import {
    ChevronDown,
    ChevronRight,
    Plus,
    X,
    Trash2,
    Settings,
    Users,
    Database,
    Box,
    Layout,
    Shield,
    AlertCircle,
    Zap,
    Tag as TagIcon,
    RefreshCw,
    Key,
    Edit,
    Lock,
    Mail,
    Check,
    CreditCard,
    Building2,
    QrCode,
    Send,
    Eye,
    EyeOff,
    Save,
    CheckCircle,
    ExternalLink,
    Copy,
    Menu,
    Sparkles,
    Share2,
    Briefcase
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { getBankSettings, saveBankSettings, VIETNAM_BANKS, runAutoVerification } from '../../utils/bankPaymentService';
import { DEFAULT_MENU_CONFIG, getMenuConfig, saveMenuConfig } from '../../utils/menuConfigService';
import {
    ADMIN_MODULES,
    COURSE_ACCOUNT_MANAGER_MODULES,
    getAdminModuleLabel
} from '../../utils/adminAccess';
import { SITE_URL } from '../../seo/routeSeo';

const slugify = (text) => {
    return text.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[\u0111\u0110]/g, "d")
        .replace(/[^a-z0-9\s]/g, "")
        .replace(/\s+/g, '-');
};

const ACCESS_TAB_OPTIONS = [
    {
        key: 'students',
        label: 'Quản lý học viên',
        description: 'Xem và quản lý danh sách học viên.',
        icon: Users,
    },
    {
        key: 'referral-customers',
        label: 'Khách hàng giới thiệu',
        description: 'Theo dõi khách hàng và kết quả giới thiệu.',
        icon: ExternalLink,
    },
];

const AdminSettings = () => {
    const sePayWebhookUrl = `${SITE_URL}/api/payments/sepay/webhook`;
    const [activeTab, setActiveTab] = useState('payment'); // 'users', 'system', 'payment'
    const [courses, setCourses] = useState([]);
    const [crmUsers, setCrmUsers] = useState([]);
    const [newCourseName, setNewCourseName] = useState("");
    const [expandedId, setExpandedId] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [webUserEmails, setWebUserEmails] = useState([]);
    const [webUsers, setWebUsers] = useState([]);
    const [isSyncingUser, setIsSyncingUser] = useState(null);
    const [editingWebUser, setEditingWebUser] = useState(null);
    const [isSavingUser, setIsSavingUser] = useState(false);
    const [webUserSearch, setWebUserSearch] = useState('');
    const [webUserRoleFilter, setWebUserRoleFilter] = useState('all');

    // Bank Payment Settings
    const [bankSettings, setBankSettings] = useState(null);
    const [isSavingBank, setIsSavingBank] = useState(false);
    const [showSecrets, setShowSecrets] = useState({});
    const [isRunningVerify, setIsRunningVerify] = useState(false);
    const [verifyResult, setVerifyResult] = useState(null);

    // Website Menu & Feature Settings
    const [menuConfig, setMenuConfig] = useState(DEFAULT_MENU_CONFIG);
    const [isSavingMenuConfig, setIsSavingMenuConfig] = useState(false);
    const [savingMenuKey, setSavingMenuKey] = useState(null);

    useEffect(() => {
        getMenuConfig().then(setMenuConfig);
    }, []);

    const handleToggleMenu = async (key) => {
        if (isSavingMenuConfig) return;

        const previousConfig = menuConfig;
        const updatedConfig = { ...menuConfig, [key]: !menuConfig[key] };
        setMenuConfig(updatedConfig);
        setIsSavingMenuConfig(true);
        setSavingMenuKey(key);

        try {
            await saveMenuConfig(updatedConfig);
            toast.success('Đã cập nhật trạng thái menu!');
        } catch (error) {
            setMenuConfig(previousConfig);
            toast.error('Lỗi khi lưu cấu hình: ' + error.message);
        } finally {
            setIsSavingMenuConfig(false);
            setSavingMenuKey(null);
        }
    };

    // Fetch Web Users to cross check
    const fetchWebUsers = async () => {
        try {
            const snap = await getDocs(collection(db, "users"));
            const emails = snap.docs.map(d => d.data().email?.toLowerCase()).filter(Boolean);
            const fullUsers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setWebUserEmails(emails);
            setWebUsers(fullUsers);
        } catch (error) {
            console.error("Error fetching web users:", error);
        }
    };

    useEffect(() => {
        fetchWebUsers();
    }, []);

    // Load bank settings
    useEffect(() => {
        getBankSettings().then(settings => setBankSettings(settings));
    }, []);

    const handleSaveBankSettings = async () => {
        if (!bankSettings) return;
        setIsSavingBank(true);
        try {
            await saveBankSettings(bankSettings);
            toast.success('Đã lưu cấu hình thanh toán!');
        } catch (error) {
            toast.error('Lỗi lưu cấu hình: ' + error.message);
        } finally {
            setIsSavingBank(false);
        }
    };

    const handleRunVerify = async () => {
        setIsRunningVerify(true);
        setVerifyResult(null);
        try {
            const result = await runAutoVerification();
            setVerifyResult(result);
            if (result.success && result.approvedCount > 0) {
                toast.success(`Đã tự động duyệt ${result.approvedCount} đơn hàng!`);
            } else if (result.success) {
                toast.success('Kiểm tra hoàn tất - Không có giao dịch khớp');
            } else {
                toast.error(result.message || result.error || 'Lỗi xác minh');
            }
        } catch (error) {
            toast.error('Lỗi: ' + error.message);
        } finally {
            setIsRunningVerify(false);
        }
    };

    const toggleSecret = (key) => {
        setShowSecrets(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const updateBankSetting = (key, value) => {
        setBankSettings(prev => ({ ...prev, [key]: value }));
    };

    const copySePayValue = async (value, label) => {
        await navigator.clipboard.writeText(value);
        toast.success(`Đã sao chép ${label}`);
    };

    // 1. Lắng nghe Khóa Học từ Firestore (Shared across CRM & Web)
    useEffect(() => {
        const unsubscribe = onSnapshot(collection(crmFirestore, "courses_config"), (snapshot) => {
            const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setCourses(list);

            // AUTO-LINK: Nếu Firestore trống nhưng CRM RealtimeDB có data, chúng ta sẽ lôi sang
            // (Thực hiện logic này phía CRM sẽ tốt hơn nhưng check ở đây để đảm bảo link)
            setIsLoading(false);
        });
        return () => unsubscribe();
    }, []);

    // 2. Lắng nghe Nhân sự từ CRM Realtime Database (Linked 100%)
    useEffect(() => {
        const usersRef = ref(crmRealtimeDB, 'system_settings/users');
        const unsubscribe = onValue(usersRef, (snapshot) => {
            const data = snapshot.val();
            if (data) {
                const list = Object.keys(data).map(k => ({ ...data[k], dbKey: k }));
                setCrmUsers(list);
            }
        });
        return () => unsubscribe();
    }, []);


    // Thêm Khóa học mới (Ghi vào Firestore cho cả 2 hệ thống thấy)
    const handleAddCourse = async () => {
        if (!newCourseName.trim()) return;
        const id = slugify(newCourseName);

        try {
            await setDoc(doc(crmFirestore, "courses_config", id), {
                id: id,
                name: newCourseName,
                type: "Khóa Miễn Phí",
                batches: [],
                createdAt: Date.now()
            });
            setNewCourseName("");
            toast.success(`Đã thêm khóa học: ${newCourseName}`);
        } catch (e) {
            toast.error("Lỗi: " + e.message);
        }
    };

    // Thêm khóa K (Batch)
    const handleAddBatch = async (courseId, newBatch) => {
        if (!newBatch.trim()) return;
        try {
            await updateDoc(doc(crmFirestore, "courses_config", courseId), {
                batches: arrayUnion(newBatch.toUpperCase())
            });
            toast.success(`Đã thêm ${newBatch}`);
        } catch (error) {
            console.error(error);
            toast.error("Lỗi thêm K");
        }
    };

    // Xóa khóa K
    const removeBatch = async (courseId, tagToRemove) => {
        try {
            await updateDoc(doc(crmFirestore, "courses_config", courseId), {
                batches: arrayRemove(tagToRemove)
            });
        } catch (error) {
            console.error(error);
            toast.error("Lỗi xóa K");
        }
    };

    // Đồng bộ user (CRM -> Web System as Admin)
    const handleSyncToWebAdmin = async (user) => {
        if (!user.email || !user.name) return;
        setIsSyncingUser(user.email);
        let secondaryApp = null;
        try {
            secondaryApp = initializeApp(firebaseConfig, "SecondaryApp_" + Date.now());
            const secondaryAuth = getAuth(secondaryApp);
            
            const userCredential = await createUserWithEmailAndPassword(secondaryAuth, user.email, "Mali@123");
            const newWebUser = userCredential.user;

            await setDoc(doc(db, "users", newWebUser.uid), {
                uid: newWebUser.uid,
                email: newWebUser.email,
                displayName: user.name,
                role: 'admin',
                createdAt: serverTimestamp()
            });

            await signOut(secondaryAuth);
            toast.success(`Đã tạo tài khoản Web Admin cho: ${user.name} (Mật khẩu: Mali@123)`, { duration: 5000 });
            fetchWebUsers();
        } catch (error) {
            console.error("Sync Error:", error);
            if (error.code === 'auth/email-already-in-use') {
                toast.error("Email này đã được dùng trên Web (Có thể là học viên hoặc đã tạo).");
            } else {
                toast.error("Lỗi đồng bộ: " + error.message);
            }
        } finally {
            if (secondaryApp) deleteApp(secondaryApp);
            setIsSyncingUser(null);
        }
    };

    // Đổi mật khẩu cho nhân viên (gửi email reset)
    const handleResetPassword = async (email) => {
        try {
            const mainAuth = getAuth();
            await sendPasswordResetEmail(mainAuth, email);
            toast.success(`Đã gửi email đặt lại mật khẩu đến: ${email}`, { duration: 5000 });
        } catch (error) {
            console.error("Reset password error:", error);
            toast.error("Lỗi gửi email: " + error.message);
        }
    };

    // Cập nhật vai trò và modules
    const handleSaveWebUser = async (userData) => {
        if (!userData?.id) return;
        setIsSavingUser(true);
        try {
            const normalizedModules = Array.isArray(userData.allowedModules)
                ? [...new Set(userData.allowedModules)]
                : [];

            await updateDoc(doc(db, "users", userData.id), {
                role: userData.role || 'student',
                allowedModules: userData.role === 'admin' ? normalizedModules : [],
            });
            toast.success(`Đã cập nhật quyền cho: ${userData.displayName || userData.email}`);
            fetchWebUsers();
            setEditingWebUser(null);
        } catch (error) {
            toast.error("Lỗi cập nhật: " + error.message);
        } finally {
            setIsSavingUser(false);
        }
    };

    const filteredWebUsers = webUsers
        .filter(user => {
            const keyword = webUserSearch.trim().toLowerCase();
            const matchesSearch = keyword.length === 0 ||
                user.email?.toLowerCase().includes(keyword) ||
                user.displayName?.toLowerCase().includes(keyword);

            const normalizedRole = user.role === 'admin' ? 'admin' : 'student';
            const matchesRole = webUserRoleFilter === 'all' || normalizedRole === webUserRoleFilter;

            return matchesSearch && matchesRole;
        })
        .sort((left, right) => {
            const roleDiff = Number(right.role === 'admin') - Number(left.role === 'admin');
            if (roleDiff !== 0) return roleDiff;

            return String(left.displayName || left.email || '').localeCompare(
                String(right.displayName || right.email || ''),
                'vi'
            );
        });

    const openWebUserEditor = (user) => {
        setEditingWebUser({
            ...user,
            allowedModules: Array.isArray(user.allowedModules) ? user.allowedModules : [],
            role: user.role || 'student',
        });
    };

    const applyWebUserPreset = (presetKey) => {
        setEditingWebUser(prev => {
            if (!prev) return prev;

            if (presetKey === 'course-account-manager') {
                return {
                    ...prev,
                    role: 'admin',
                    allowedModules: [...COURSE_ACCOUNT_MANAGER_MODULES],
                };
            }

            if (presetKey === 'full-admin') {
                return {
                    ...prev,
                    role: 'admin',
                    allowedModules: [],
                };
            }

            return {
                ...prev,
                role: 'student',
                allowedModules: [],
            };
        });
    };

    const toggleWebUserAccessTab = (moduleKey) => {
        setEditingWebUser(prev => {
            if (!prev) return prev;

            const currentModules = Array.isArray(prev.allowedModules)
                ? prev.allowedModules
                : [];
            const hasFullAccess = prev.role === 'admin' && currentModules.length === 0;
            const selectedTabs = hasFullAccess
                ? ACCESS_TAB_OPTIONS.map(tab => tab.key)
                : ACCESS_TAB_OPTIONS
                    .filter(tab => currentModules.includes(tab.key))
                    .map(tab => tab.key);
            const isSelected = selectedTabs.includes(moduleKey);

            if (isSelected && selectedTabs.length === 1) {
                toast.error('Tài khoản admin cần được chọn ít nhất một tab.');
                return prev;
            }

            const nextTabs = isSelected
                ? selectedTabs.filter(key => key !== moduleKey)
                : [...selectedTabs, moduleKey];

            return {
                ...prev,
                role: 'admin',
                allowedModules: nextTabs,
            };
        });
    };

    const adminWebUserCount = webUsers.filter(user => user.role === 'admin').length;

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <Settings className="w-6 h-6 text-slate-400" />
                        Cấu Hình Hệ Thống (LINKED CRM)
                    </h1>
                    <p className="text-sm text-slate-500">Dữ liệu được đồng bộ hóa trực tiếp với hệ thống Antigravity CRM</p>
                </div>

                {/* Connection Badge */}
                <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-600 rounded-full border border-emerald-100 text-xs font-bold">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                    CONNECTED TO CRM
                </div>
            </div>

            {/* TAB SELECTOR */}
            <div className="flex flex-wrap gap-2 bg-white/50 p-1.5 rounded-2xl border border-slate-200">
                <button
                    onClick={() => setActiveTab('payment')}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'payment' ? 'bg-green-600 text-white shadow-lg' : 'text-slate-500 hover:bg-white'}`}
                >
                    <CreditCard size={18} /> THANH TOÁN NGÂN HÀNG
                </button>
                <button
                    onClick={() => setActiveTab('menu_config')}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'menu_config' ? 'bg-amber-600 text-white shadow-lg' : 'text-slate-500 hover:bg-white'}`}
                >
                    <Menu size={18} /> CẤU HÌNH MENU & TÍNH NĂNG
                </button>
                <button
                    onClick={() => setActiveTab('users')}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'users' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-white'}`}
                >
                    <Users size={18} /> NHÂN SỰ CRM
                </button>
                <button
                    onClick={() => setActiveTab('web_accounts')}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'web_accounts' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:bg-white'}`}
                >
                    <Lock size={18} /> TÀI KHOẢN WEB
                </button>
                <button
                    onClick={() => setActiveTab('system')}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'system' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-white'}`}
                >
                    <Layout size={18} /> THAM SỐ KHÓA HỌC
                </button>
            </div>

            {/* MAIN CONTENT AREA */}
            <div className="grid grid-cols-1 gap-6">

                {/* TAB: CẤU HÌNH MENU & TÍNH NĂNG */}
                {activeTab === 'menu_config' && (
                    <div className="space-y-6">
                        <div className="flex items-start gap-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-5">
                            <div className="shrink-0 rounded-xl bg-amber-100 p-3 text-amber-700">
                                <Sparkles size={24} aria-hidden="true" />
                            </div>
                            <div>
                                <h3 className="text-base font-black text-amber-950">Quản lý Bật / Tắt Menu & Tính năng</h3>
                                <p className="mt-1 text-sm leading-relaxed text-amber-900">
                                    Bật hoặc tắt công tắc để ẩn/hiện các mục trên thanh điều hướng website. Thay đổi được lưu vào Firestore và có hiệu lực ngay lập tức.
                                </p>
                            </div>
                        </div>

                        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="topbar-settings-heading">
                            <h4 id="topbar-settings-heading" className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-800">
                                <Share2 className="h-4 w-4 text-amber-600" aria-hidden="true" />
                                Tính năng & Nút trên thanh Topbar
                            </h4>
                            <div className="divide-y divide-slate-100">
                                {[
                                    {
                                        key: 'showAffiliate',
                                        label: 'Tính năng Kiếm tiền Affiliate',
                                        description: 'Ẩn nút Affiliate trên đầu trang, trong menu cá nhân và nút lấy link tiếp thị trong khóa học.',
                                        icon: Share2,
                                    },
                                    {
                                        key: 'showRecruitment',
                                        label: 'Nút Tuyển dụng',
                                        description: 'Ẩn hoặc hiện nút Tuyển dụng trên thanh topbar và menu di động.',
                                        icon: Briefcase,
                                    },
                                ].map((item) => {
                                    const isEnabled = menuConfig[item.key] !== false;
                                    const ItemIcon = item.icon;

                                    return (
                                        <div key={item.key} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <ItemIcon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                                                    <span className="text-sm font-bold text-slate-900">{item.label}</span>
                                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${isEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                        {isEnabled ? 'Đang bật' : 'Đã ẩn'}
                                                    </span>
                                                    {savingMenuKey === item.key && (
                                                        <span className="text-xs font-semibold text-amber-700" role="status">Đang lưu...</span>
                                                    )}
                                                </div>
                                                <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.description}</p>
                                            </div>
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={isEnabled}
                                                aria-label={`${isEnabled ? 'Ẩn' : 'Hiện'} ${item.label}`}
                                                disabled={isSavingMenuConfig}
                                                onClick={() => handleToggleMenu(item.key)}
                                                className="inline-flex min-h-11 min-w-14 shrink-0 items-center justify-center self-end rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 sm:self-auto"
                                            >
                                                <span className={`relative inline-flex h-6 w-11 rounded-full transition-colors duration-200 ${isEnabled ? 'bg-emerald-600' : 'bg-slate-300'}`} aria-hidden="true">
                                                    <span className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform duration-200 ${isEnabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
                                                </span>
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>

                        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="navbar-settings-heading">
                            <h4 id="navbar-settings-heading" className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-800">
                                <Menu className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                                Các mục trên thanh Menu chính (Navbar)
                            </h4>
                            <div className="divide-y divide-slate-100">
                                {[
                                    { key: 'showTraining', label: 'Chương trình đào tạo', path: '/dao-tao', description: 'Trang các khóa đào tạo trực tiếp và chuyên sâu' },
                                    { key: 'showHypnosis', label: 'Thôi miên', path: '/thoi-mien', description: 'Trang nghe các bản thôi miên tiềm thức' },
                                    { key: 'showOnlineCourses', label: 'Khóa Học Online', path: '/khoa-hoc', description: 'Trang danh sách khóa học trực tuyến' },
                                    { key: 'showAbout', label: 'Giới thiệu', path: '/gioi-thieu', description: 'Trang thông tin về Mali Edu và Mong Coaching' },
                                    { key: 'showTestimonials', label: 'Cảm nhận học viên', path: '/cam-nhan', description: 'Trang chia sẻ kết quả từ học viên' },
                                    { key: 'showHome', label: 'Trang chủ', path: '/', description: 'Khi tắt, menu sẽ ẩn Trang chủ và khách vào đường dẫn / sẽ được chuyển đến Khóa Học Online.' },
                                ].map((item) => {
                                    const isEnabled = menuConfig[item.key] !== false;

                                    return (
                                        <div key={item.key} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-sm font-bold text-slate-900">{item.label}</span>
                                                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">{item.path}</code>
                                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${isEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                        {isEnabled ? 'Hiển thị' : 'Đã ẩn'}
                                                    </span>
                                                    {savingMenuKey === item.key && (
                                                        <span className="text-xs font-semibold text-amber-700" role="status">Đang lưu...</span>
                                                    )}
                                                </div>
                                                <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.description}</p>
                                            </div>
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={isEnabled}
                                                aria-label={`${isEnabled ? 'Ẩn' : 'Hiện'} ${item.label}`}
                                                disabled={isSavingMenuConfig}
                                                onClick={() => handleToggleMenu(item.key)}
                                                className="inline-flex min-h-11 min-w-14 shrink-0 items-center justify-center self-end rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 sm:self-auto"
                                            >
                                                <span className={`relative inline-flex h-6 w-11 rounded-full transition-colors duration-200 ${isEnabled ? 'bg-emerald-600' : 'bg-slate-300'}`} aria-hidden="true">
                                                    <span className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform duration-200 ${isEnabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
                                                </span>
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    </div>
                )}

                {/* TAB: THANH TOÁN NGÂN HÀNG */}
                {activeTab === 'payment' && bankSettings && (
                    <div className="space-y-6">
                        {/* Header Info */}
                        <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-2xl p-5 flex items-start gap-4">
                            <div className="p-3 bg-green-100 rounded-xl text-green-700 shrink-0">
                                <CreditCard size={24} />
                            </div>
                            <div className="flex-1">
                                <h3 className="font-bold text-green-900">Cấu hình Thanh toán Tự động</h3>
                                <p className="text-sm text-green-700 mt-1">
                                    Thiết lập thông tin tài khoản ngân hàng để tạo QR Code VietQR và kết nối webhook để tự động duyệt đơn hàng khi phát hiện giao dịch phù hợp.
                                </p>
                            </div>
                            <div className="shrink-0">
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={bankSettings.isEnabled || false}
                                        onChange={e => updateBankSetting('isEnabled', e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-slate-200 peer-focus:ring-2 peer-focus:ring-green-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                                    <span className="ml-2 text-sm font-bold text-green-800">{bankSettings.isEnabled ? 'Đang bật' : 'Đã tắt'}</span>
                                </label>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {/* Card 1: Thông tin ngân hàng */}
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                                <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50">
                                    <div className="p-2 bg-blue-100 rounded-xl text-blue-700"><Building2 size={20} /></div>
                                    <div>
                                        <h4 className="font-bold text-slate-800">Thông tin Tài khoản Ngân hàng</h4>
                                        <p className="text-xs text-slate-500">Dùng để tạo mã QR VietQR cho khách hàng</p>
                                    </div>
                                </div>
                                <div className="p-5 space-y-4">
                                    {/* Chọn ngân hàng */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Ngân hàng *</label>
                                        <select
                                            value={bankSettings.bankId || ''}
                                            onChange={e => {
                                                const bank = VIETNAM_BANKS.find(b => b.id === e.target.value);
                                                updateBankSetting('bankId', e.target.value);
                                                if (bank) updateBankSetting('bankName', bank.name);
                                            }}
                                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-sm font-medium"
                                        >
                                            <option value="">-- Chọn ngân hàng --</option>
                                            {VIETNAM_BANKS.map(bank => (
                                                <option key={bank.id} value={bank.id}>{bank.name}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Số tài khoản */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Số tài khoản *</label>
                                        <input
                                            type="text"
                                            value={bankSettings.accountNo || ''}
                                            onChange={e => updateBankSetting('accountNo', e.target.value)}
                                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-sm font-mono font-bold"
                                            placeholder="0123456789"
                                        />
                                    </div>

                                    {/* Tên chủ tài khoản */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Tên chủ tài khoản * (IN HOA)</label>
                                        <input
                                            type="text"
                                            value={bankSettings.accountName || ''}
                                            onChange={e => updateBankSetting('accountName', e.target.value.toUpperCase())}
                                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-sm font-bold uppercase"
                                            placeholder="NGUYEN VAN A"
                                        />
                                    </div>

                                    {/* Chi nhánh */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Chi nhánh (tùy chọn)</label>
                                        <input
                                            type="text"
                                            value={bankSettings.branch || ''}
                                            onChange={e => updateBankSetting('branch', e.target.value)}
                                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-sm"
                                            placeholder="Chi nhánh Hà Nội"
                                        />
                                    </div>

                                    {/* Prefix nội dung CK */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Prefix nội dung chuyển khoản *</label>
                                        <div className="flex gap-2 items-center">
                                            <input
                                                type="text"
                                                value={bankSettings.transferPrefix || 'MALI'}
                                                onChange={e => updateBankSetting('transferPrefix', e.target.value.toUpperCase())}
                                                className="w-32 px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-sm font-mono font-bold uppercase"
                                                placeholder="MALI"
                                            />
                                            <span className="text-slate-400 text-sm">+</span>
                                            <div className="flex-1 px-3 py-2.5 rounded-xl bg-yellow-50 border border-yellow-200 text-sm font-mono text-yellow-800 font-bold">
                                                {bankSettings.transferPrefix || 'MALI'} 123456
                                            </div>
                                        </div>
                                        <p className="text-xs text-slate-400 mt-1">Ví dụ: Khách sẽ nhập nội dung "<strong>{bankSettings.transferPrefix || 'MALI'} MALI-442972</strong>"</p>
                                    </div>

                                    {/* Template QR */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Template QR VietQR</label>
                                        <select
                                            value={bankSettings.qrTemplate || 'compact2'}
                                            onChange={e => updateBankSetting('qrTemplate', e.target.value)}
                                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all text-sm"
                                        >
                                            <option value="compact2">compact2 (Khuyến nghị - Đẹp nhất)</option>
                                            <option value="compact">compact (Nhỏ gọn)</option>
                                            <option value="qr_only">qr_only (Chỉ QR)</option>
                                            <option value="print">print (Bản in)</option>
                                        </select>
                                    </div>

                                    {/* Preview QR */}
                                    {bankSettings.accountNo && bankSettings.bankId && (
                                        <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col items-center gap-3">
                                            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Xem trước QR Code</p>
                                            <img
                                                src={`https://img.vietqr.io/image/${bankSettings.bankId}-${bankSettings.accountNo}-${bankSettings.qrTemplate || 'compact2'}.png?amount=500000&addInfo=${encodeURIComponent((bankSettings.transferPrefix || 'MALI') + ' MALI-123456')}&accountName=${encodeURIComponent(bankSettings.accountName || '')}`}
                                                alt="QR Preview"
                                                className="w-48 h-auto rounded-lg shadow-md"
                                                onError={e => e.target.style.display = 'none'}
                                            />
                                            <p className="text-xs text-slate-400 text-center">QR mẫu với 500,000đ</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Card 2: Xác minh tự động */}
                            <div className="space-y-6">
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                                    <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50">
                                        <div className="p-2 bg-green-100 rounded-xl text-green-700"><Zap size={20} /></div>
                                        <div>
                                            <h4 className="font-bold text-slate-800">Xác minh Tự động</h4>
                                            <p className="text-xs text-slate-500">Nhận giao dịch realtime và tự động cấp khóa học</p>
                                        </div>
                                    </div>
                                    <div className="p-5 space-y-4">
                                        {/* Bật/tắt tự động */}
                                        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                                            <div>
                                                <p className="text-sm font-bold text-slate-700">Tự động duyệt đơn hàng</p>
                                                <p className="text-xs text-slate-500">Kích hoạt khóa học ngay khi phát hiện giao dịch khớp</p>
                                            </div>
                                            <label className="relative inline-flex items-center cursor-pointer ml-4">
                                                <input
                                                    type="checkbox"
                                                    checked={bankSettings.autoApproveEnabled || false}
                                                    onChange={e => updateBankSetting('autoApproveEnabled', e.target.checked)}
                                                    className="sr-only peer"
                                                />
                                                <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                                            </label>
                                        </div>

                                        {/* Phương thức */}
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Phương thức xác minh</label>
                                            <div className="grid grid-cols-1 gap-2">
                                                {[
                                                    { value: 'manual', label: '👤 Thủ công', desc: 'Admin duyệt tay qua trang Quản lý Đơn hàng' },
                                                    { value: 'sepay', label: '⚡ SePay Webhook', desc: 'Realtime, hỗ trợ tài khoản MB Bank' },
                                                    { value: 'casso', label: '💎 Casso API', desc: 'Có phí - Realtime qua API Casso.vn' },
                                                ].map(opt => (
                                                    <label key={opt.value} className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${bankSettings.autoVerifyMethod === opt.value ? 'border-green-500 bg-green-50' : 'border-slate-200 hover:border-slate-300'}`}>
                                                        <input
                                                            type="radio"
                                                            name="verifyMethod"
                                                            value={opt.value}
                                                            checked={bankSettings.autoVerifyMethod === opt.value}
                                                            onChange={e => updateBankSetting('autoVerifyMethod', e.target.value)}
                                                            className="mt-1"
                                                        />
                                                        <div>
                                                            <p className="text-sm font-bold text-slate-800">{opt.label}</p>
                                                            <p className="text-xs text-slate-500">{opt.desc}</p>
                                                        </div>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>

                                        {/* SePay Config */}
                                        {bankSettings.autoVerifyMethod === 'sepay' && (
                                            <div className="space-y-3 p-4 bg-blue-50 rounded-xl border border-blue-200">
                                                <div className="flex items-center justify-between">
                                                    <p className="text-sm font-bold text-blue-800">⚡ Cấu hình SePay</p>
                                                    <a href="https://sepay.vn" target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline flex items-center gap-1">
                                                        sepay.vn <ExternalLink size={10} />
                                                    </a>
                                                </div>
                                                <div className="rounded-lg border border-blue-200 bg-white p-3">
                                                    <label className="block text-xs font-bold text-blue-700 mb-1.5">URL WEBHOOK TIỀN VÀO</label>
                                                    <div className="flex items-center gap-2">
                                                        <code className="min-w-0 flex-1 break-all text-xs text-slate-700">{sePayWebhookUrl}</code>
                                                        <button
                                                            type="button"
                                                            onClick={() => copySePayValue(sePayWebhookUrl, 'URL webhook')}
                                                            className="shrink-0 rounded-lg border border-blue-200 p-2 text-blue-700 hover:bg-blue-50"
                                                            title="Sao chép URL"
                                                        >
                                                            <Copy size={15} />
                                                        </button>
                                                    </div>
                                                </div>
                                                <div className="space-y-2 text-xs leading-5 text-blue-800">
                                                    <p><strong>1.</strong> Tạo tài khoản SePay và kết nối tài khoản MB nhận tiền.</p>
                                                    <p><strong>2.</strong> Tạo webhook loại <strong>Tiền vào</strong>, dữ liệu JSON, bật HMAC-SHA256 và chế độ thử nghiệm trước.</p>
                                                    <p><strong>3.</strong> Dán URL ở trên. Secret HMAC phải trùng với secret đặt trong Firebase bằng lệnh:</p>
                                                    <div className="flex items-center gap-2 rounded-lg bg-slate-900 p-2 text-white">
                                                        <code className="min-w-0 flex-1 break-all">firebase functions:secrets:set SEPAY_WEBHOOK_SECRET</code>
                                                        <button
                                                            type="button"
                                                            onClick={() => copySePayValue('firebase functions:secrets:set SEPAY_WEBHOOK_SECRET', 'lệnh Firebase')}
                                                            className="shrink-0 rounded-md p-1.5 hover:bg-white/10"
                                                        >
                                                            <Copy size={14} />
                                                        </button>
                                                    </div>
                                                    <p><strong>4.</strong> Bật “Tự động duyệt đơn hàng”, lưu cấu hình, thử một đơn nhỏ rồi mới chuyển webhook sang hoạt động thật.</p>
                                                </div>
                                                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                                                    Không nhập secret/API key vào trang web. Secret chỉ được lưu trong Firebase Secret Manager để người mua không thể đọc được.
                                                </div>
                                                <a
                                                    href="https://developer.sepay.vn/vi/sepay-webhooks/tao-webhook"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                                                >
                                                    Mở hướng dẫn webhook chính thức <ExternalLink size={11} />
                                                </a>
                                            </div>
                                        )}

                                        {/* Casso Config */}
                                        {bankSettings.autoVerifyMethod === 'casso' && (
                                            <div className="space-y-3 p-4 bg-purple-50 rounded-xl border border-purple-200">
                                                <div className="flex items-center justify-between">
                                                    <p className="text-sm font-bold text-purple-800">💎 Cấu hình Casso</p>
                                                    <a href="https://casso.vn" target="_blank" rel="noopener noreferrer" className="text-xs text-purple-600 hover:underline flex items-center gap-1">
                                                        casso.vn <ExternalLink size={10} />
                                                    </a>
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-purple-700 mb-1">Casso API Key</label>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type={showSecrets.cassoKey ? 'text' : 'password'}
                                                            value={bankSettings.cassoApiKey || ''}
                                                            onChange={e => updateBankSetting('cassoApiKey', e.target.value)}
                                                            className="flex-1 px-3 py-2 rounded-lg border border-purple-200 bg-white focus:outline-none focus:ring-2 focus:ring-purple-300 text-sm font-mono"
                                                            placeholder="AK_xxxxxxxxxxxxxxxxxx"
                                                        />
                                                        <button type="button" onClick={() => toggleSecret('cassoKey')} className="px-3 py-2 bg-white border border-purple-200 rounded-lg text-purple-600 hover:bg-purple-50">
                                                            {showSecrets.cassoKey ? <EyeOff size={16} /> : <Eye size={16} />}
                                                        </button>
                                                    </div>
                                                </div>
                                                <p className="text-xs text-purple-600">
                                                    💡 <strong>Hướng dẫn:</strong> Đăng nhập Casso → Cài đặt → API Key → Tạo mới.
                                                </p>
                                            </div>
                                        )}

                                        {/* Run Manual Check */}
                                        {bankSettings.autoVerifyMethod === 'casso' && (
                                            <div className="pt-2">
                                                <button
                                                    onClick={handleRunVerify}
                                                    disabled={isRunningVerify}
                                                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 transition-all disabled:opacity-50"
                                                >
                                                    {isRunningVerify ? (
                                                        <><RefreshCw size={16} className="animate-spin" /> Đang kiểm tra giao dịch...</>
                                                    ) : (
                                                        <><Zap size={16} /> Chạy xác minh ngay</>  
                                                    )}
                                                </button>
                                                {verifyResult && (
                                                    <div className={`mt-3 p-3 rounded-xl text-sm ${verifyResult.success ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-red-50 border border-red-200 text-red-800'}`}>
                                                        {verifyResult.success ? (
                                                            <>
                                                                <p className="font-bold">✅ Kết quả từ {verifyResult.source}</p>
                                                                <p>Đã kiểm tra: {verifyResult.transactionsChecked} giao dịch</p>
                                                                <p>Đã duyệt: <strong>{verifyResult.approvedCount}</strong> đơn hàng</p>
                                                            </>
                                                        ) : (
                                                            <p>❌ {verifyResult.message || verifyResult.error}</p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Telegram Notifications */}
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                                    <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50">
                                        <div className="p-2 bg-sky-100 rounded-xl text-sky-700"><Send size={20} /></div>
                                        <div>
                                            <h4 className="font-bold text-slate-800">Thông báo Telegram (tùy chọn)</h4>
                                            <p className="text-xs text-slate-500">Nhận thông báo khi có đơn hàng mới</p>
                                        </div>
                                    </div>
                                    <div className="p-5 space-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Bot Token</label>
                                            <div className="flex gap-2">
                                                <input
                                                    type={showSecrets.telegramToken ? 'text' : 'password'}
                                                    value={bankSettings.telegramBotToken || ''}
                                                    onChange={e => updateBankSetting('telegramBotToken', e.target.value)}
                                                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-mono"
                                                    placeholder="123456:ABCdefGHijklMNOPqrstUVWxyz"
                                                />
                                                <button type="button" onClick={() => toggleSecret('telegramToken')} className="px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-200">
                                                    {showSecrets.telegramToken ? <EyeOff size={16} /> : <Eye size={16} />}
                                                </button>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Chat ID</label>
                                            <input
                                                type="text"
                                                value={bankSettings.telegramChatId || ''}
                                                onChange={e => updateBankSetting('telegramChatId', e.target.value)}
                                                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 text-sm font-mono"
                                                placeholder="-1001234567890 hoặc @username"
                                            />
                                        </div>
                                        <p className="text-xs text-slate-400">
                                            💡 Tạo bot tại @BotFather → Lấy chat ID tại @userinfobot
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Save Button */}
                        <div className="flex justify-end">
                            <button
                                onClick={handleSaveBankSettings}
                                disabled={isSavingBank}
                                className="flex items-center gap-2 px-8 py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 shadow-lg shadow-green-600/30 transition-all disabled:opacity-50"
                            >
                                {isSavingBank ? (
                                    <><RefreshCw size={18} className="animate-spin" /> Đang lưu...</>
                                ) : (
                                    <><Save size={18} /> Lưu cấu hình thanh toán</>
                                )}
                            </button>
                        </div>
                    </div>
                )}

                {/* TAB: THAM SỐ HỆ THỐNG */}
                {activeTab === 'system' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* 1. Cấu Hình Sản Phẩm (Khóa Học) */}
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden h-fit">
                            <div className="p-6">
                                <div className="flex items-center gap-3 mb-6">
                                    <div className="p-2.5 bg-blue-50 rounded-xl text-blue-600">
                                        <Box size={24} />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tight">Cấu Hình Sản Phẩm</h2>
                                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Shared config via Firestore</p>
                                    </div>
                                </div>

                                <div className="space-y-4 mb-6">
                                    <input
                                        type="text"
                                        value={newCourseName}
                                        onChange={(e) => setNewCourseName(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleAddCourse()}
                                        placeholder="Tên khóa học mới (VD: Khơi thông dòng tiền)..."
                                        className="w-full px-4 py-3.5 rounded-2xl border border-slate-200 outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all font-medium text-slate-700 placeholder:text-slate-400 shadow-inner bg-slate-50/10"
                                    />
                                </div>

                                {/* Danh sách khóa học */}
                                <div className="space-y-3">
                                    {isLoading ? (
                                        <div className="text-center py-10 text-slate-400">Đang tải...</div>
                                    ) : courses.length === 0 ? (
                                        <div className="text-center py-10 text-slate-300 italic border-2 border-dashed border-slate-100 rounded-3xl">Chưa có khóa học nào trên Firestore</div>
                                    ) : courses.map(course => (
                                        <div key={course.id} className="group border border-slate-100 rounded-2xl overflow-hidden shadow-sm transition-all hover:border-blue-200">
                                            <div
                                                className={`p-4 flex items-center justify-between cursor-pointer transition-colors ${expandedId === course.id ? 'bg-blue-50/30' : 'bg-white'}`}
                                                onClick={() => setExpandedId(expandedId === course.id ? null : course.id)}
                                            >
                                                <div className="flex items-center gap-3">
                                                    {expandedId === course.id ? <ChevronDown size={18} className="text-blue-500" /> : <ChevronRight size={18} className="text-slate-400" />}
                                                    <span className={`font-bold transition-colors ${expandedId === course.id ? 'text-blue-600' : 'text-slate-700'}`}>{course.name}</span>
                                                </div>
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        if (window.confirm("Xóa khóa học này khỏi hệ thống?")) deleteDoc(doc(crmFirestore, "courses_config", course.id));
                                                    }}
                                                    className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>

                                            {expandedId === course.id && (
                                                <div className="p-5 bg-white border-t border-slate-50 space-y-5">
                                                    <div className="border border-slate-100 rounded-2xl p-4 bg-slate-50/20">
                                                        <div className="flex flex-wrap gap-2 mb-4">
                                                            {course.batches && course.batches.length > 0 ? course.batches.map(k => (
                                                                <div key={k} className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 border border-blue-100 text-blue-600 rounded-xl text-xs font-black shadow-sm group/tag">
                                                                    {k}
                                                                    <X size={14} className="cursor-pointer hover:text-red-500 transition-colors" onClick={() => removeBatch(course.id, k)} />
                                                                </div>
                                                            )) : (
                                                                <p className="text-xs text-slate-400 italic">Chưa có khóa K nào</p>
                                                            )}
                                                        </div>
                                                        <input
                                                            type="text"
                                                            placeholder="Thêm K (VD: K38)..."
                                                            className="w-full text-xs font-bold text-slate-500 outline-none bg-transparent placeholder:text-slate-300 border-t border-slate-100 pt-3"
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter') {
                                                                    handleAddBatch(course.id, e.currentTarget.value);
                                                                    e.currentTarget.value = "";
                                                                }
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* 2. Cấu hình CRM Statuses/Meta (Linked to RTDB) */}
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden h-fit p-6">
                            <div className="flex items-center gap-3 mb-6">
                                <div className="p-2.5 bg-orange-50 rounded-xl text-orange-600">
                                    <Zap size={24} />
                                </div>
                                <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tight">Cấu hình Luồng Lead</h2>
                            </div>
                            <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100 text-amber-800 italic text-sm">
                                Các tham số về Trạng thái Lead, Nguồn Chi tiêu hiện đang được quản lý tập trung tại Web CRM.
                                <br /><br />
                                <b>Lưu ý:</b> Các khóa học được thêm tại đây sẽ xuất hiện ngay lập tức trên CRM để Sale chọn.
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB: QUẢN LÝ NHÂN SỰ (LINKED DATA) */}
                {activeTab === 'users' && (
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 bg-indigo-50 rounded-xl text-indigo-600">
                                    <Users size={24} />
                                </div>
                                <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tight">Nhân Sự Hệ Thống CRM</h2>
                            </div>
                        </div>
                        <div className="overflow-x-auto p-4">
                            <table className="w-full text-sm text-left border-collapse">
                                <thead>
                                    <tr className="text-slate-400 font-bold uppercase text-[10px] tracking-widest border-b">
                                        <th className="p-4">Nhân sự</th>
                                        <th className="p-4">Vai trò / Team</th>
                                        <th className="p-4">Trạng thái</th>
                                        <th className="p-4">Truy cập lần cuối</th>
                                        <th className="p-4 text-right">Tài Khoản Web</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {crmUsers.map(user => (
                                        <tr key={user.email} className="border-b last:border-0 hover:bg-slate-50 transition-colors">
                                            <td className="p-4">
                                                <div className="font-bold text-slate-700">{user.name}</div>
                                                <div className="text-xs text-slate-400 font-mono">{user.email}</div>
                                            </td>
                                            <td className="p-4">
                                                <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg text-[10px] font-black uppercase mr-2">{user.role}</span>
                                                <span className="text-xs font-bold text-slate-400">{user.team}</span>
                                            </td>
                                            <td className="p-4">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${user.isActive ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                                                    {user.isActive ? 'HOẠT ĐỘNG' : 'ĐÃ KHÓA'}
                                                </span>
                                            </td>
                                            <td className="p-4 text-xs text-slate-400 font-mono italic">
                                                {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Chưa đăng nhập'}
                                            </td>
                                            <td className="p-4 text-right">
                                                {webUserEmails.includes(user.email?.toLowerCase()) ? (
                                                    <span className="px-2.5 py-1 bg-blue-50 text-blue-600 rounded-lg text-[10px] font-bold border border-blue-100">
                                                        ĐÃ CÓ TÀI KHOẢN
                                                    </span>
                                                ) : (
                                                    <button 
                                                        onClick={() => handleSyncToWebAdmin(user)}
                                                        disabled={isSyncingUser === user.email}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold transition hover:bg-slate-800 disabled:opacity-50"
                                                    >
                                                        {isSyncingUser === user.email ? (
                                                            <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                                        ) : (
                                                            <RefreshCw size={12} />
                                                        )}
                                                        Tạo tài khoản
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB: QUẢN LÝ TÀI KHOẢN WEB */}
                {activeTab === 'web_accounts' && (
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 bg-indigo-50 rounded-xl text-indigo-600">
                                    <Lock size={24} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tight">Quản lý Tài Khoản Web Admin</h2>
                                    <p className="text-xs text-slate-400">Thay đổi mật khẩu, vai trò, và quyền truy cập module cho từng nhân viên</p>
                                </div>
                            </div>
                        </div>
                        <div className="p-4 border-b border-slate-100 bg-white flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div className="flex flex-col gap-3 md:flex-row md:items-center w-full">
                                <input
                                    type="text"
                                    value={webUserSearch}
                                    onChange={(e) => setWebUserSearch(e.target.value)}
                                    placeholder="Tìm theo tên hoặc email..."
                                    className="w-full md:max-w-md px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                                />
                                <select
                                    value={webUserRoleFilter}
                                    onChange={(e) => setWebUserRoleFilter(e.target.value)}
                                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                                >
                                    <option value="all">Tất cả vai trò</option>
                                    <option value="admin">Quản trị viên</option>
                                    <option value="student">Học viên</option>
                                </select>
                            </div>
                            <div className="text-xs font-bold text-slate-500">
                                Kết quả: {filteredWebUsers.length} tài khoản | Admin: {adminWebUserCount}
                            </div>
                        </div>
                        <div className="overflow-x-auto p-4">
                            {filteredWebUsers.length === 0 ? (
                                <div className="text-center py-16 text-slate-400">
                                    <Lock size={40} className="mx-auto mb-4 text-slate-200" />
                                    <p className="font-bold">Chưa có tài khoản Admin nào</p>
                                    <p className="text-xs mt-1">Hãy đồng bộ từ tab Nhân sự CRM trước</p>
                                </div>
                            ) : (
                                <table className="w-full text-sm text-left border-collapse">
                                    <thead>
                                        <tr className="text-slate-400 font-bold uppercase text-[10px] tracking-widest border-b">
                                            <th className="p-4">Tài khoản</th>
                                            <th className="p-4">Vai trò</th>
                                            <th className="p-4">Module được phép</th>
                                            <th className="p-4 text-right">Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredWebUsers.map(user => (
                                            <tr key={user.id} className="border-b last:border-0 hover:bg-slate-50 transition-colors">
                                                <td className="p-4">
                                                    <div className="font-bold text-slate-700">{user.displayName || 'Unnamed'}</div>
                                                    <div className="text-xs text-slate-400 font-mono">{user.email}</div>
                                                </td>
                                                <td className="p-4">
                                                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                                                        user.role === 'admin' ? 'bg-purple-100 text-purple-700 border border-purple-200' : 'bg-green-100 text-green-700 border border-green-200'
                                                    }`}>
                                                        {user.role === 'admin' ? 'ADMIN' : 'HỌC VIÊN'}
                                                    </span>
                                                </td>
                                                <td className="p-4">
                                                    <div className="flex flex-wrap gap-1">
                                                        {user.role !== 'admin' ? (
                                                            <span className="text-xs text-slate-500 italic">Chưa được cấp quyền quản trị</span>
                                                        ) : (!user.allowedModules || user.allowedModules.length === 0) ? (
                                                            <span className="text-xs text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">TOÀN QUYỀN</span>
                                                        ) : (
                                                            user.allowedModules.map(m => {
                                                                const mod = ADMIN_MODULES.find(am => am.key === m) || { label: getAdminModuleLabel(m) };
                                                                return mod ? (
                                                                    <span key={m} className="text-[10px] font-bold bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded border border-blue-100">
                                                                        {mod.label}
                                                                    </span>
                                                                ) : null;
                                                            })
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="p-4 text-right">
                                                    <button
                                                        onClick={() => openWebUserEditor(user)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold transition hover:bg-indigo-700"
                                                    >
                                                        <Edit size={12} /> Chỉnh sửa
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                )}

                {/* MODAL: CHỈNH SỬA TÀI KHOẢN WEB */}
                {editingWebUser && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4" onClick={() => setEditingWebUser(null)}>
                        <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden" onClick={e => e.stopPropagation()}>
                            {/* Modal Header */}
                            <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="text-lg font-bold text-slate-800">Chỉnh sửa tài khoản</h3>
                                        <p className="text-xs text-slate-400 mt-0.5">{editingWebUser.displayName || editingWebUser.email}</p>
                                    </div>
                                    <button onClick={() => setEditingWebUser(null)} className="p-2 hover:bg-slate-100 rounded-xl transition">
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <div className="p-6 space-y-6 max-h-[65vh] overflow-y-auto">
                                {/* 1. MẬT KHẨU */}
                                <div className="border border-slate-100 rounded-2xl p-4 space-y-3">
                                    <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                                        <Key size={16} className="text-orange-500" />
                                        Mật khẩu
                                    </div>
                                    <p className="text-xs text-slate-400">Gửi email đặt lại mật khẩu cho nhân viên. Họ sẽ nhận được link để tự đặt mật khẩu mới.</p>
                                    <button
                                        onClick={() => handleResetPassword(editingWebUser.email)}
                                        disabled={isSavingUser}
                                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-orange-500 text-white rounded-xl text-sm font-bold transition hover:bg-orange-600 disabled:opacity-50"
                                    >
                                        <Mail size={14} /> Gửi email đặt lại mật khẩu
                                    </button>
                                </div>

                                {/* 2. VAI TRÒ */}
                                <div className="border border-slate-100 rounded-2xl p-4 space-y-3">
                                    <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                                        <Shield size={16} className="text-purple-500" />
                                        Vai trò
                                    </div>
                                    <div className="flex gap-3">
                                        <button
                                            onClick={() => setEditingWebUser(prev => ({ ...prev, role: 'admin' }))}
                                            className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-2 transition-all ${
                                                editingWebUser.role === 'admin'
                                                    ? 'border-purple-500 bg-purple-50 text-purple-700'
                                                    : 'border-slate-200 text-slate-400 hover:border-slate-300'
                                            }`}
                                        >
                                            🛡️ Admin
                                        </button>
                                        <button
                                            onClick={() => setEditingWebUser(prev => ({ ...prev, role: 'student' }))}
                                            className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-2 transition-all ${
                                                editingWebUser.role === 'student'
                                                    ? 'border-green-500 bg-green-50 text-green-700'
                                                    : 'border-slate-200 text-slate-400 hover:border-slate-300'
                                            }`}
                                        >
                                            🎓 Học viên
                                        </button>
                                    </div>
                                </div>

                                {/* 3. PHÂN QUYỀN MODULE */}
                                <div className="border border-slate-100 rounded-2xl p-4 space-y-3">
                                    <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                                        <Zap size={16} className="text-amber-500" />
                                        Preset phân quyền
                                    </div>
                                    <p className="text-xs text-slate-400">
                                        Dùng preset để nâng nhanh học viên thành quản trị đúng nhóm nhiệm vụ.
                                    </p>
                                    <div className="grid grid-cols-1 gap-2">
                                        <button
                                            onClick={() => applyWebUserPreset('course-account-manager')}
                                            className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left transition hover:bg-amber-100"
                                        >
                                            <div>
                                                <div className="text-sm font-bold text-amber-800">Cấp tài khoản khóa học</div>
                                                <div className="text-xs text-amber-700">Tự gán role admin và module Dashboard + Học viên.</div>
                                            </div>
                                            <CheckCircle size={16} className="text-amber-600" />
                                        </button>
                                        <button
                                            onClick={() => applyWebUserPreset('full-admin')}
                                            className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-left transition hover:bg-indigo-100"
                                        >
                                            <div>
                                                <div className="text-sm font-bold text-indigo-800">Quản trị toàn quyền</div>
                                                <div className="text-xs text-indigo-700">Cho phép truy cập toàn bộ khu vực admin.</div>
                                            </div>
                                            <Shield size={16} className="text-indigo-600" />
                                        </button>
                                        <button
                                            onClick={() => applyWebUserPreset('student')}
                                            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100"
                                        >
                                            <div>
                                                <div className="text-sm font-bold text-slate-700">Học viên thường</div>
                                                <div className="text-xs text-slate-500">Bỏ role quản trị và thu hồi module admin.</div>
                                            </div>
                                            <Users size={16} className="text-slate-500" />
                                        </button>
                                    </div>
                                </div>

                                <div className="border border-slate-100 rounded-2xl p-4 space-y-3">
                                        <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                                            <Layout size={16} className="text-blue-500" />
                                            Phân quyền từng tab
                                        </div>
                                        <p className="text-xs text-slate-400">
                                            Chọn riêng từng tab mà tài khoản này được phép truy cập.
                                        </p>
                                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                            {ACCESS_TAB_OPTIONS.map(tab => {
                                                const isAdmin = editingWebUser.role === 'admin';
                                                const hasFullAccess = isAdmin && (
                                                    !editingWebUser.allowedModules
                                                    || editingWebUser.allowedModules.length === 0
                                                );
                                                const isChecked = isAdmin && (
                                                    hasFullAccess
                                                    || editingWebUser.allowedModules.includes(tab.key)
                                                );
                                                const TabIcon = tab.icon;

                                                return (
                                                    <button
                                                        type="button"
                                                        key={tab.key}
                                                        onClick={() => toggleWebUserAccessTab(tab.key)}
                                                        className={`flex min-h-[104px] items-start gap-3 rounded-xl border p-3 text-left transition-all ${
                                                            isChecked
                                                                ? 'border-blue-300 bg-blue-50 text-blue-700 shadow-sm'
                                                                : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                                                        }`}
                                                    >
                                                        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                                            isChecked ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-400'
                                                        }`}>
                                                            <TabIcon size={17} />
                                                        </span>
                                                        <span className="min-w-0 flex-1">
                                                            <span className="flex items-center justify-between gap-2">
                                                                <span className="text-sm font-bold">{tab.label}</span>
                                                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                                                    isChecked
                                                                        ? 'border-blue-600 bg-blue-600 text-white'
                                                                        : 'border-slate-300 bg-white'
                                                                }`}>
                                                                    {isChecked && <Check size={13} />}
                                                                </span>
                                                            </span>
                                                            <span className="mt-1 block text-xs font-normal leading-5 opacity-80">
                                                                {tab.description}
                                                            </span>
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        {editingWebUser.role !== 'admin' && (
                                            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700">
                                                Chọn một tab sẽ tự chuyển vai trò sang Admin và chỉ cấp quyền cho tab đã chọn.
                                            </p>
                                        )}
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div className="p-6 border-t border-slate-100 flex items-center gap-3">
                                <button
                                    onClick={() => setEditingWebUser(null)}
                                    className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 transition"
                                >
                                    Hủy
                                </button>
                                <button
                                    onClick={() => handleSaveWebUser(editingWebUser)}
                                    disabled={isSavingUser}
                                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {isSavingUser ? (
                                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    ) : (
                                        <Check size={16} />
                                    )}
                                    Lưu thay đổi
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB: DATA SOURCES */}
                {activeTab === 'sources' && (
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 bg-rose-50 rounded-xl text-rose-600">
                                    <Database size={24} />
                                </div>
                                <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tight">Data Source Mapping</h2>
                            </div>
                        </div>
                        <div className="p-6">
                            <SourceTable courses={courses} />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

const SourceTable = ({ courses }) => {
    const [sources, setSources] = useState([]);

    useEffect(() => {
        const unsub = onSnapshot(collection(crmFirestore, "source_configs"), (snap) => {
            setSources(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });
        return unsub;
    }, []);

    const updateSource = async (id, field, value) => {
        try {
            await updateDoc(doc(crmFirestore, "source_configs", id), { [field]: value });
        } catch { toast.error("Lỗi cập nhật"); }
    };

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left">
                <thead>
                    <tr className="text-[10px] font-black text-slate-400 uppercase tracking-[2px] border-b border-slate-100">
                        <th className="pb-4 px-2">Mã Source Key</th>
                        <th className="pb-4 px-2">Khóa học Đích</th>
                        <th className="pb-4 px-2">Mã K</th>
                        <th className="pb-4 text-right">Thao tác</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                    {sources.map(src => (
                        <tr key={src.id} className="group hover:bg-slate-50/50 transition-colors">
                            <td className="py-4 px-2">
                                <span className="font-mono font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded-lg text-sm">{src.id}</span>
                            </td>
                            <td className="py-4 px-2">
                                <select
                                    className="bg-transparent font-bold text-slate-600 outline-none text-sm w-full"
                                    value={src.targetCourseId}
                                    onChange={(e) => updateSource(src.id, 'targetCourseId', e.target.value)}
                                >
                                    <option value="">-- Chọn khóa --</option>
                                    {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                            </td>
                            <td className="py-4 px-2">
                                <select
                                    className="bg-transparent font-bold text-blue-600 outline-none text-sm w-full"
                                    value={src.targetK}
                                    onChange={(e) => updateSource(src.id, 'targetK', e.target.value)}
                                >
                                    <option value="">-- Chọn K --</option>
                                    {(() => {
                                        const course = courses.find(c => String(c.id) === String(src.targetCourseId) || slugify(c.name || "") === String(src.targetCourseId));
                                        return course?.batches?.map(k => (
                                            <option key={k} value={k}>{k}</option>
                                        ));
                                    })()}
                                </select>
                            </td>
                            <td className="py-4 text-right">
                                <button onClick={() => deleteDoc(doc(crmFirestore, "source_configs", src.id))} className="p-2 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all">
                                    <Trash2 size={16} />
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default AdminSettings;
