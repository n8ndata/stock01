import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  FileBarChart2,
  LogOut,
  Menu,
  Package,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  isBootstrappedAdminEmail,
  VALIDATION,
  type AppSettings,
  type AppView,
  type ConfirmDialogState,
  type LoginLog,
  type MovementType,
  type Product,
  type ReportLog,
  type ReportLogType,
  type StockMovement,
  type UserProfile,
  type UserSecret,
} from './types';
import {
  db,
  googleSignIn,
  handleFirestoreError,
  initAuth,
  logout,
  OperationType,
  reconnectWorkspaceAccess,
} from './lib/firebase';
import {
  createSaltedPasswordRecord,
  getDeviceSummary,
  verifySaltedPassword,
} from './lib/crypto';
import {
  getRoleLabel,
  getStockStatus,
  getTodayISODate,
  STARTER_PRODUCTS,
} from './lib/format';
import {
  buildDailySummaryEmailHtml,
  buildStockAlertEmailHtml,
  createStockSpreadsheet,
  sendGmailHtmlEmail,
  syncDataToGoogleSheet,
  WorkspaceAuthError,
} from './lib/workspaceApi';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ConfirmModal } from './components/ConfirmModal';
import { SignedOutLanding } from './components/SignedOutLanding';
import { AppPasswordLockModal } from './components/AppPasswordLockModal';
import { AdminAccessModal } from './components/AdminAccessModal';
import { DashboardView } from './components/DashboardView';
import { WithdrawView } from './components/WithdrawView';
import { InventoryView } from './components/InventoryView';
import { ReportsView } from './components/ReportsView';
import { AdminView } from './components/AdminView';
import { ProductFormModal, type ProductFormValues } from './components/ProductFormModal';
import { StockMovementModal } from './components/StockMovementModal';

const DEFAULT_SETTINGS: AppSettings = {
  companyName: 'คลังสินค้าหลัก StockPulse',
  alertRecipients: [],
  dailyReportEnabled: true,
  dailyReportTime: '18:00',
  monthlyBudget: 150000,
  spreadsheetId: '',
  spreadsheetUrl: '',
  lastDailyReportDate: '',
  updatedBy: '',
};

interface ToastNotice {
  id: number;
  message: string;
  tone: 'success' | 'warning' | 'error';
}

function StockPulseApp() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [signingInMode, setSigningInMode] = useState<'user' | 'admin' | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [appPasswordUnlocked, setAppPasswordUnlocked] = useState(false);
  const [adminSessionUnlocked, setAdminSessionUnlocked] = useState(false);
  const [adminAccessModalOpen, setAdminAccessModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [reportLogs, setReportLogs] = useState<ReportLog[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementInitialProductId, setMovementInitialProductId] = useState<string | null>(null);
  const [movementInitialType, setMovementInitialType] = useState<MovementType>('IN');
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [dailyReportDue, setDailyReportDue] = useState(false);

  const loginLoggedForUidRef = useRef<string | null>(null);
  const loginIntentRef = useRef<'user' | 'admin' | null>(null);

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 1. Auth readiness gate
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setFirebaseUser(signedInUser);
        setWorkspaceToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        loginLoggedForUidRef.current = null;
        setAppPasswordUnlocked(false);
        setAdminSessionUnlocked(false);
        setAdminAccessModalOpen(false);
        setFirebaseUser(null);
        setWorkspaceToken(null);
        setProfile(null);
        setProducts([]);
        setMovements([]);
        setUsersList([]);
        setLoginLogs([]);
        setReportLogs([]);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, []);

  // 2. Ensure UserProfile exists, record real login event once per session, subscribe to own profile
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const email = firebaseUser.email ?? '';
    const displayName = (firebaseUser.displayName || email.split('@')[0] || 'ผู้ใช้งาน').slice(0, VALIDATION.DISPLAY_NAME_MAX);
    const userRef = doc(db, 'users', uid);
    let active = true;

    const ensureProfileAndLogLogin = async () => {
      try {
        const snap = await getDoc(userRef);
        const isBootAdmin = isBootstrappedAdminEmail(email) && firebaseUser.emailVerified;
        let resolvedRole: UserProfile['role'] = isBootAdmin ? 'admin' : 'staff';

        if (!snap.exists()) {
          await setDoc(userRef, {
            uid,
            email,
            displayName,
            role: resolvedRole,
            department: isBootAdmin ? 'บริหารคลังสินค้า' : 'ปฏิบัติการ',
            active: true,
            hasAppPassword: false,
            lastLoginAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const existingData = snap.data() as UserProfile;
          const needsAdminUpgrade = isBootAdmin && (existingData.role !== 'admin' || !existingData.active);
          resolvedRole = needsAdminUpgrade ? 'admin' : existingData.role;
          if (needsAdminUpgrade) {
            await updateDoc(userRef, {
              role: 'admin',
              active: true,
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else if (loginLoggedForUidRef.current !== uid) {
            await updateDoc(userRef, {
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        if (loginLoggedForUidRef.current !== uid) {
          loginLoggedForUidRef.current = uid;
          try {
            await addDoc(collection(db, 'loginLogs'), {
              uid,
              email,
              displayName,
              role: resolvedRole,
              method: 'GOOGLE',
              deviceInfo: getDeviceSummary(),
              createdAt: serverTimestamp(),
            });
          } catch (logErr) {
            console.warn('Login log write skipped:', logErr);
          }
        }
      } catch (error) {
        console.error('Failed to ensure user profile:', error);
        if (active) {
          const message = error instanceof Error ? error.message : 'ไม่สามารถสร้างข้อมูลบัญชีผู้ใช้ได้';
          showToast(
            message.toLowerCase().includes('permission')
              ? 'บัญชีนี้ยังไม่มีสิทธิ์เข้าถึงฐานข้อมูล กรุณาตรวจสอบว่าอีเมลยืนยันตัวตนแล้ว'
              : 'เกิดข้อผิดพลาดในการโหลดข้อมูลบัญชีผู้ใช้ กรุณาลองใหม่อีกครั้ง',
            'error',
          );
        }
      }
    };
    void ensureProfileAndLogLogin();

    const unsubscribe = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [firebaseUser, showToast]);

  const isBootAdmin = Boolean(
    firebaseUser && isBootstrappedAdminEmail(firebaseUser.email) && firebaseUser.emailVerified,
  );
  // Strictly ONE Admin in the entire system: sarawut193543@gmail.com
  const effectiveRole: UserProfile['role'] = isBootAdmin
    ? 'admin'
    : profile?.role === 'admin'
      ? 'staff'
      : (profile?.role ?? 'staff');
  const isAdmin = isBootAdmin;
  const requiresAppPasswordGate =
    !isBootAdmin && Boolean(profile?.hasAppPassword) && !appPasswordUnlocked;

  // Route users after clicking the separate Admin login button (never bypasses real role check)
  useEffect(() => {
    if (!firebaseUser || !profile || !loginIntentRef.current) return;
    const intent = loginIntentRef.current;
    loginIntentRef.current = null;
    if (intent === 'admin') {
      if (isBootAdmin) {
        if (adminSessionUnlocked) {
          setActiveView('admin');
        } else {
          setAdminAccessModalOpen(true);
        }
      } else {
        setActiveView('withdraw');
        showToast(
          'สิทธิ์ Admin สงวนไว้สำหรับบัญชีผู้ดูแลระบบหลัก sarawut193543@gmail.com เท่านั้น ระบบนำเข้าหน้าเบิกออกสินค้าแทน',
          'warning',
        );
      }
    }
  }, [firebaseUser, profile, isBootAdmin, adminSessionUnlocked, showToast]);

  // Ensure non-Admin users never remain on Admin-only views
  useEffect(() => {
    if (!isAdmin && (activeView === 'reports' || activeView === 'admin')) {
      setActiveView('withdraw');
    }
  }, [isAdmin, activeView]);

  // 3. Real-time Firestore listeners (bounded & strictly matching security rules)
  useEffect(() => {
    if (!firebaseUser || !profile || !profile.active || requiresAppPasswordGate) return;
    setLoadingData(true);

    // Products listener (Admin sees all; Non-Admin sees active catalog only)
    const productsQuery = isAdmin
      ? query(collection(db, 'products'), orderBy('sku'), limit(250))
      : query(collection(db, 'products'), where('isActive', '==', true), limit(250));

    const unsubProducts = onSnapshot(
      productsQuery,
      (snap) => {
        const list: Product[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        list.sort((a, b) => a.sku.localeCompare(b.sku));
        setProducts(list);
        setLoadingData(false);
      },
      (error) => {
        setLoadingData(false);
        handleFirestoreError(error, OperationType.LIST, 'products');
      },
    );

    // Movements listener (Admin sees all; Non-Admin sees their own withdrawals only)
    const movementsQuery = isAdmin
      ? query(collection(db, 'movements'), orderBy('createdAt', 'desc'), limit(200))
      : query(collection(db, 'movements'), where('recordedByUid', '==', firebaseUser.uid), limit(100));

    const unsubMovements = onSnapshot(
      movementsQuery,
      (snap) => {
        const list: StockMovement[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StockMovement, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setMovements(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'movements');
      },
    );

    // Admin-only listeners: settings, reportLogs, users, loginLogs
    let unsubLogs = () => {};
    let unsubSettings = () => {};
    let unsubUsers = () => {};
    let unsubLoginLogs = () => {};

    if (isAdmin) {
      unsubLogs = onSnapshot(
        query(collection(db, 'reportLogs'), orderBy('createdAt', 'desc'), limit(30)),
        (snap) => {
          const list: ReportLog[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReportLog, 'id'>),
          }));
          list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          setReportLogs(list);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'reportLogs');
        },
      );

      unsubSettings = onSnapshot(
        doc(db, 'settings', 'app'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<AppSettings>;
            setSettings({
              ...DEFAULT_SETTINGS,
              ...data,
              alertRecipients: Array.isArray(data.alertRecipients) ? data.alertRecipients : [],
            });
          } else {
            setSettings({
              ...DEFAULT_SETTINGS,
              alertRecipients: firebaseUser.email ? [firebaseUser.email] : [],
            });
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, 'settings/app');
        },
      );

      unsubUsers = onSnapshot(
        query(collection(db, 'users'), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as UserProfile);
          list.sort((a, b) => a.email.localeCompare(b.email));
          setUsersList(list);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'users');
        },
      );

      unsubLoginLogs = onSnapshot(
        query(collection(db, 'loginLogs'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          const list: LoginLog[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LoginLog, 'id'>),
          }));
          list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          setLoginLogs(list);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'loginLogs');
        },
      );
    }

    return () => {
      unsubProducts();
      unsubMovements();
      unsubLogs();
      unsubSettings();
      unsubUsers();
      unsubLoginLogs();
    };
  }, [firebaseUser, profile?.active, isAdmin, requiresAppPasswordGate]); // eslint-disable-line react-hooks/exhaustive-deps

  // 4. Daily Summary Schedule Checker (Admin only)
  useEffect(() => {
    if (!isAdmin || !settings.dailyReportEnabled) {
      setDailyReportDue(false);
      return;
    }
    const checkDue = () => {
      const now = new Date();
      const today = getTodayISODate();
      if (settings.lastDailyReportDate === today) {
        setDailyReportDue(false);
        return;
      }
      const [targetH, targetM] = settings.dailyReportTime.split(':').map(Number);
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const targetMinutes = (targetH || 0) * 60 + (targetM || 0);
      setDailyReportDue(nowMinutes >= targetMinutes);
    };
    checkDue();
    const timer = window.setInterval(checkDue, 60_000);
    return () => window.clearInterval(timer);
  }, [isAdmin, settings.dailyReportEnabled, settings.dailyReportTime, settings.lastDailyReportDate]);

  // Derived alerts
  const alertCounts = useMemo(() => {
    const active = products.filter((p) => p.isActive);
    const out = active.filter((p) => getStockStatus(p) === 'out');
    const low = active.filter((p) => getStockStatus(p) === 'low');
    return { out, low, total: out.length + low.length };
  }, [products]);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products],
  );

  // Auth handlers
  const handleLogin = async (mode: 'user' | 'admin' = 'user') => {
    setIsLoggingIn(true);
    setSigningInMode(mode);
    setAuthNotice(null);
    loginIntentRef.current = mode;
    try {
      loginLoggedForUidRef.current = null;
      setAppPasswordUnlocked(false);
      setAdminSessionUnlocked(false);
      const result = await googleSignIn();
      const signedIsBootAdmin =
        isBootstrappedAdminEmail(result.user.email) && result.user.emailVerified;
      setFirebaseUser(result.user);
      setWorkspaceToken(result.accessToken);
      setNeedsAuth(false);
      if (mode === 'admin' && signedIsBootAdmin) {
        loginIntentRef.current = null;
        setAdminAccessModalOpen(true);
      }
    } catch (err) {
      loginIntentRef.current = null;
      console.error('Login failed:', err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setAuthNotice('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปแล้วกดเข้าสู่ระบบอีกครั้ง');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('ยกเลิกหน้าต่างเข้าสู่ระบบ Google แล้ว กรุณาลองใหม่อีกครั้ง');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthNotice('โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase Authentication กรุณาติดต่อผู้ดูแลระบบ');
      } else if (code === 'auth/network-request-failed') {
        setAuthNotice('ไม่สามารถเชื่อมต่ออินเทอร์เน็ตหรือเซิร์ฟเวอร์ Google ได้ กรุณาลองอีกครั้ง');
      } else {
        setAuthNotice(
          `ไม่สามารถเข้าสู่ระบบด้วย Google ได้${code ? ` (${code})` : ''} กรุณาลองใหม่อีกครั้ง`,
        );
      }
    } finally {
      setIsLoggingIn(false);
      setSigningInMode(null);
    }
  };

  const handleSetupAdminCredentials = async (username: string, newPassword: string) => {
    if (!firebaseUser || !isBootAdmin) return;
    const cleanUsername = username.trim().slice(0, VALIDATION.DISPLAY_NAME_MAX);
    const { passwordSalt, passwordHash } = await createSaltedPasswordRecord(newPassword);
    const batch = writeBatch(db);
    batch.set(doc(db, 'userSecrets', firebaseUser.uid), {
      uid: firebaseUser.uid,
      passwordSalt,
      passwordHash,
      updatedByUid: firebaseUser.uid,
      updatedByName: cleanUsername,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', firebaseUser.uid), {
      displayName: cleanUsername,
      role: 'admin',
      active: true,
      hasAppPassword: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await addDoc(collection(db, 'loginLogs'), {
      uid: firebaseUser.uid,
      email: firebaseUser.email ?? '',
      displayName: cleanUsername,
      role: 'admin',
      method: 'APP_PASSWORD_UNLOCK',
      deviceInfo: getDeviceSummary(),
      createdAt: serverTimestamp(),
    });
    setAppPasswordUnlocked(true);
    setAdminSessionUnlocked(true);
    setAdminAccessModalOpen(false);
    setActiveView('admin');
    showToast('ตั้งรหัสผ่าน Admin และเข้าสู่ระบบหลังบ้านเรียบร้อยแล้ว');
  };

  const handleVerifyAdminCredentials = async (
    username: string,
    password: string,
  ): Promise<boolean> => {
    if (!firebaseUser || !isBootAdmin) return false;
    const expectedUsername = (profile?.displayName || 'Sarawut').trim().toLowerCase();
    if (username.trim().toLowerCase() !== expectedUsername) {
      return false;
    }
    const secretSnap = await getDoc(doc(db, 'userSecrets', firebaseUser.uid));
    if (!secretSnap.exists()) {
      return false;
    }
    const secret = secretSnap.data() as UserSecret;
    const matched = await verifySaltedPassword(password, secret.passwordSalt, secret.passwordHash);
    if (matched) {
      setAppPasswordUnlocked(true);
      setAdminSessionUnlocked(true);
      setAdminAccessModalOpen(false);
      setActiveView('admin');
      await addDoc(collection(db, 'loginLogs'), {
        uid: firebaseUser.uid,
        email: firebaseUser.email ?? '',
        displayName: (profile?.displayName || 'Sarawut').slice(0, VALIDATION.DISPLAY_NAME_MAX),
        role: 'admin',
        method: 'APP_PASSWORD_UNLOCK',
        deviceInfo: getDeviceSummary(),
        createdAt: serverTimestamp(),
      });
    }
    return matched;
  };

  const handleVerifyAppPassword = async (password: string): Promise<boolean> => {
    if (!firebaseUser) return false;
    const secretSnap = await getDoc(doc(db, 'userSecrets', firebaseUser.uid));
    if (!secretSnap.exists()) {
      setAppPasswordUnlocked(true);
      return true;
    }
    const secret = secretSnap.data() as UserSecret;
    const matched = await verifySaltedPassword(password, secret.passwordSalt, secret.passwordHash);
    if (matched) {
      setAppPasswordUnlocked(true);
      await addDoc(collection(db, 'loginLogs'), {
        uid: firebaseUser.uid,
        email: firebaseUser.email ?? '',
        displayName: (profile?.displayName || firebaseUser.displayName || firebaseUser.email || 'User').slice(0, VALIDATION.DISPLAY_NAME_MAX),
        role: effectiveRole,
        method: 'APP_PASSWORD_UNLOCK',
        deviceInfo: getDeviceSummary(),
        createdAt: serverTimestamp(),
      });
    }
    return matched;
  };

  const handleReconnectGoogle = async (): Promise<string | null> => {
    try {
      const token = await reconnectWorkspaceAccess();
      setWorkspaceToken(token);
      if (token) {
        showToast('เชื่อมต่อสิทธิ์ Gmail และ Google Sheets เรียบร้อยแล้ว');
      }
      return token;
    } catch {
      showToast('ไม่สามารถเชื่อมต่อบัญชี Google ได้ กรุณาลองอีกครั้ง', 'error');
      return null;
    }
  };

  const ensureWorkspaceToken = async (): Promise<string | null> => {
    if (workspaceToken) return workspaceToken;
    return handleReconnectGoogle();
  };

  const handleLogout = async () => {
    loginLoggedForUidRef.current = null;
    setAppPasswordUnlocked(false);
    setAdminSessionUnlocked(false);
    setAdminAccessModalOpen(false);
    await logout();
    showToast('ออกจากระบบเรียบร้อยแล้ว');
  };

  // Report audit log helper (Admin only)
  const writeReportLog = async (params: {
    type: ReportLogType;
    recipients: string[];
    subject: string;
    summary: string;
    status: 'SENT' | 'FAILED';
  }) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      await addDoc(collection(db, 'reportLogs'), {
        type: params.type,
        recipients: params.recipients.slice(0, VALIDATION.RECIPIENTS_MAX),
        subject: params.subject.slice(0, VALIDATION.SUBJECT_MAX),
        summary: params.summary.slice(0, VALIDATION.SUMMARY_MAX),
        status: params.status,
        sentByUid: firebaseUser.uid,
        sentByName: (profile?.displayName || firebaseUser.displayName || firebaseUser.email || 'Admin').slice(0, VALIDATION.DISPLAY_NAME_MAX),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Failed to log report event:', error);
    }
  };

  // Product CRUD (Admin only)
  const handleSaveProduct = async (values: ProductFormValues) => {
    if (!firebaseUser || !isAdmin) return;
    const actorName = (profile?.displayName || firebaseUser.email || 'Admin').slice(0, VALIDATION.DISPLAY_NAME_MAX);
    try {
      if (editingProduct) {
        await updateDoc(doc(db, 'products', editingProduct.id), {
          ...values,
          updatedBy: actorName,
          updatedAt: serverTimestamp(),
        });
        showToast(`แก้ไขสินค้า ${values.sku} เรียบร้อยแล้ว`);
      } else {
        await addDoc(collection(db, 'products'), {
          ...values,
          updatedBy: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`เพิ่มสินค้า ${values.sku} เข้าคลังเรียบร้อยแล้ว`);
      }
    } catch (error) {
      handleFirestoreError(error, editingProduct ? OperationType.UPDATE : OperationType.CREATE, 'products');
    }
  };

  const handleDeleteProduct = (product: Product) => {
    if (!isAdmin) return;
    setConfirmState({
      open: true,
      title: `ลบสินค้า ${product.sku}?`,
      description: `คุณต้องการลบรายการ "${product.name}" ออกจากฐานข้อมูลคลังสินค้าอย่างถาวรหรือไม่ การกระทำนี้ไม่สามารถย้อนกลับได้`,
      confirmLabel: 'ลบสินค้า',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'products', product.id));
          showToast(`ลบสินค้า ${product.sku} เรียบร้อยแล้ว`);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `products/${product.id}`);
        }
      },
    });
  };

  const handleSeedStarterData = async () => {
    if (!firebaseUser || !isAdmin) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      const actorName = (profile?.displayName || firebaseUser.email || 'Admin').slice(0, VALIDATION.DISPLAY_NAME_MAX);
      for (const item of STARTER_PRODUCTS) {
        const ref = doc(collection(db, 'products'));
        batch.set(ref, {
          ...item,
          isActive: true,
          updatedBy: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('โหลดชุดสินค้าเริ่มต้น 8 รายการเรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products');
    } finally {
      setSeeding(false);
    }
  };

  // Gmail Stockout / Low-Stock Alert Sender (Admin only)
  const handleSendStockAlertEmail = (mode: 'out' | 'all_attention', overrideOutItems?: Product[]) => {
    if (!firebaseUser || !isAdmin) return;
    const outList = overrideOutItems ?? alertCounts.out;
    const lowList = mode === 'out' ? [] : alertCounts.low;
    const targets = [...outList, ...lowList];
    if (targets.length === 0) {
      showToast('ไม่มีรายการสินค้าหมดสต็อกหรือใกล้หมดในขณะนี้', 'warning');
      return;
    }
    const recipients = settings.alertRecipients.length > 0
      ? settings.alertRecipients
      : firebaseUser.email
        ? [firebaseUser.email]
        : [];
    if (recipients.length === 0) {
      showToast('กรุณาระบุอีเมลผู้รับในหน้า Admin Panel -> ตั้งค่าการแจ้งเตือน', 'warning');
      return;
    }

    const subject =
      mode === 'out'
        ? `[แจ้งเตือนด่วน] สินค้าหมดสต็อก ${outList.length} รายการ — ${settings.companyName}`
        : `[แจ้งเตือนคลังสินค้า] หมดสต็อก ${outList.length} / ใกล้หมด ${lowList.length} รายการ — ${settings.companyName}`;

    setConfirmState({
      open: true,
      title: 'ยืนยันการส่งอีเมลแจ้งเตือนผ่าน Gmail',
      description: `ระบบจะส่งอีเมลจากบัญชี Google ของคุณไปยัง:\n${recipients.join(', ')}\n\nรายการที่จะส่งแจ้งเตือน (${targets.length} รายการ):`,
      detailItems: targets.map((p) => `${p.sku} · ${p.name} (คงเหลือ ${p.quantity} ${p.unit})`),
      confirmLabel: 'ส่งอีเมลแจ้งเตือน',
      tone: 'warning',
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) return;
        const actorName = profile?.displayName || firebaseUser.email || 'Admin';
        const htmlBody = buildStockAlertEmailHtml({
          companyName: settings.companyName,
          outOfStock: outList,
          lowStock: lowList,
          triggeredBy: actorName,
        });
        try {
          await sendGmailHtmlEmail({ accessToken: token, to: recipients, subject, htmlBody });
          await writeReportLog({
            type: mode === 'out' ? 'OUT_OF_STOCK_ALERT' : 'LOW_STOCK_ALERT',
            recipients,
            subject,
            summary: `ส่งแจ้งเตือนสินค้าหมด ${outList.length} รายการ / ใกล้หมด ${lowList.length} รายการ`,
            status: 'SENT',
          });
          showToast('ส่งอีเมลแจ้งเตือนผ่าน Gmail เรียบร้อยแล้ว');
        } catch (err) {
          if (err instanceof WorkspaceAuthError) setWorkspaceToken(null);
          const msg = err instanceof Error ? err.message : 'ส่งอีเมลไม่สำเร็จ';
          await writeReportLog({
            type: mode === 'out' ? 'OUT_OF_STOCK_ALERT' : 'LOW_STOCK_ALERT',
            recipients,
            subject,
            summary: msg,
            status: 'FAILED',
          });
          showToast(msg, 'error');
        }
      },
    });
  };

  // Record Stock Movement (atomic writeBatch; non-admins strictly OUT only)
  const handleRecordMovement = async (params: {
    product: Product;
    type: MovementType;
    quantity: number;
    note: string;
  }) => {
    if (!firebaseUser) return;
    const { product, quantity, note } = params;
    const effectiveType: MovementType = isAdmin ? params.type : 'OUT';
    const previousQty = product.quantity;
    const newQty =
      effectiveType === 'IN' ? previousQty + quantity : effectiveType === 'OUT' ? previousQty - quantity : quantity;
    if (newQty < 0) {
      throw new Error(`เบิกออกเกินจำนวนคงเหลือ (${previousQty} ${product.unit})`);
    }
    const deltaQty = effectiveType === 'ADJUST' ? Math.abs(newQty - previousQty) : quantity;
    const totalValue = Number((deltaQty * product.unitCost).toFixed(2));
    const actorName = (profile?.displayName || firebaseUser.displayName || firebaseUser.email || 'User').slice(0, VALIDATION.DISPLAY_NAME_MAX);

    try {
      const batch = writeBatch(db);
      const productRef = doc(db, 'products', product.id);
      const movementRef = doc(collection(db, 'movements'));

      batch.update(productRef, {
        quantity: newQty,
        updatedBy: actorName,
        updatedAt: serverTimestamp(),
      });

      batch.set(movementRef, {
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        category: product.category,
        type: effectiveType,
        quantity: deltaQty,
        unitCost: product.unitCost,
        totalValue,
        previousQty,
        newQty,
        note,
        recordedByUid: firebaseUser.uid,
        recordedByName: actorName,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      showToast(`บันทึก${effectiveType === 'IN' ? 'รับเข้า' : effectiveType === 'OUT' ? 'เบิกออก' : 'ปรับยอด'} ${product.sku} สำเร็จ`);

      if (newQty === 0 && previousQty > 0 && isAdmin) {
        const updatedProduct: Product = { ...product, quantity: 0 };
        window.setTimeout(() => {
          handleSendStockAlertEmail('out', [updatedProduct]);
        }, 250);
      } else if (newQty === 0 && previousQty > 0) {
        showToast(`แจ้งเตือน: ${product.name} หมดสต็อกแล้ว กรุณาแจ้งผู้ดูแลระบบ`, 'warning');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'movements');
    }
  };

  // Daily Summary Report Gmail Sender (Admin only)
  const handleSendDailySummaryEmail = (kpiSnapshot?: { monthSpend: number }) => {
    if (!firebaseUser || !isAdmin) return;
    const recipients = settings.alertRecipients.length > 0
      ? settings.alertRecipients
      : firebaseUser.email
        ? [firebaseUser.email]
        : [];
    if (recipients.length === 0) {
      showToast('กรุณาระบุอีเมลผู้รับในหน้า Admin Panel -> ตั้งค่าการแจ้งเตือน', 'warning');
      return;
    }

    const today = getTodayISODate();
    const subject = `รายงานสรุปยอดสินค้าประจำวัน (${today}) — ${settings.companyName}`;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMovements = movements.filter((m) => {
      const dt = m.createdAt?.toDate ? m.createdAt.toDate() : null;
      return dt ? dt >= todayStart : false;
    });

    const computedMonthSpend = kpiSnapshot?.monthSpend ?? (() => {
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      return movements
        .filter((m) => m.type === 'IN' && (m.createdAt?.toDate?.() ?? new Date(0)) >= monthStart)
        .reduce((s, m) => s + m.totalValue, 0);
    })();

    setConfirmState({
      open: true,
      title: 'ยืนยันส่งรายงานสรุปยอดสินค้าประจำวัน',
      description: `ส่งสรุปยอดคงคลัง มูลค่าสต็อก ความเคลื่อนไหววันนี้ (${todayMovements.length} รายการ) และรายการต้องสั่งซื้อผ่าน Gmail ไปยัง:\n${recipients.join(', ')}`,
      confirmLabel: 'ส่งรายงานทาง Gmail',
      tone: 'primary',
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) return;
        const htmlBody = buildDailySummaryEmailHtml({
          companyName: settings.companyName,
          products,
          todayMovements,
          monthlyBudget: settings.monthlyBudget,
          monthSpend: computedMonthSpend,
          triggeredBy: profile?.displayName || firebaseUser.email || 'Admin',
        });
        try {
          await sendGmailHtmlEmail({ accessToken: token, to: recipients, subject, htmlBody });
          await setDoc(
            doc(db, 'settings', 'app'),
            {
              ...settings,
              lastDailyReportDate: today,
              updatedBy: profile?.displayName || firebaseUser.email || 'Admin',
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
          setDailyReportDue(false);
          await writeReportLog({
            type: 'DAILY_SUMMARY',
            recipients,
            subject,
            summary: `ส่งรายงานประจำวันสำเร็จ (SKU: ${products.filter((p) => p.isActive).length}, หมดสต็อก: ${alertCounts.out.length}, ใกล้หมด: ${alertCounts.low.length})`,
            status: 'SENT',
          });
          showToast('ส่งรายงานสรุปประจำวันผ่าน Gmail เรียบร้อยแล้ว');
        } catch (err) {
          if (err instanceof WorkspaceAuthError) setWorkspaceToken(null);
          const msg = err instanceof Error ? err.message : 'ส่งรายงานไม่สำเร็จ';
          await writeReportLog({
            type: 'DAILY_SUMMARY',
            recipients,
            subject,
            summary: msg,
            status: 'FAILED',
          });
          showToast(msg, 'error');
        }
      },
    });
  };

  // Google Sheets Sync (Admin only)
  const handleSyncGoogleSheet = (
    mode: 'existing' | 'new',
    sheetIdInput: string,
    kpiRows: (string | number)[][],
  ) => {
    if (!firebaseUser || !isAdmin) return;
    setConfirmState({
      open: true,
      title: mode === 'new' ? 'สร้างและซิงก์ Google Sheets ใหม่' : 'อัปเดตข้อมูลไปยัง Google Sheets',
      description:
        mode === 'new'
          ? 'ระบบจะสร้างไฟล์ Google Sheets ใหม่ในบัญชี Google ของคุณพร้อม 3 แท็บ (Inventory, Movements, KPI_Executive) และเขียนข้อมูลล่าสุดลงไป'
          : `ระบบจะเขียนทับข้อมูลในแท็บ Inventory, Movements และ KPI_Executive ของสเปรดชีต ID: ${sheetIdInput}`,
      confirmLabel: mode === 'new' ? 'สร้างและซิงก์ข้อมูล' : 'ยืนยันซิงก์ข้อมูล',
      tone: 'primary',
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) return;
        try {
          let targetId = sheetIdInput;
          let targetUrl = settings.spreadsheetUrl;

          if (mode === 'new') {
            const created = await createStockSpreadsheet({
              accessToken: token,
              companyName: settings.companyName,
            });
            targetId = created.spreadsheetId;
            targetUrl = created.spreadsheetUrl;
          } else {
            targetUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(targetId)}/edit`;
          }

          await syncDataToGoogleSheet({
            accessToken: token,
            spreadsheetId: targetId,
            products: products.filter((p) => p.isActive),
            movements,
            kpiRows,
          });

          await setDoc(
            doc(db, 'settings', 'app'),
            {
              ...settings,
              spreadsheetId: targetId,
              spreadsheetUrl: targetUrl,
              updatedBy: profile?.displayName || firebaseUser.email || 'Admin',
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );

          await writeReportLog({
            type: 'SHEETS_SYNC',
            recipients: [`Sheet:${targetId.slice(0, 18)}`],
            subject: 'ซิงก์ข้อมูลสต็อกและ KPI ไปยัง Google Sheets',
            summary: `อัปเดต ${products.filter((p) => p.isActive).length} SKU และ ${movements.length} รายการเคลื่อนไหว`,
            status: 'SENT',
          });
          showToast('ซิงก์ข้อมูลไปยัง Google Sheets เรียบร้อยแล้ว');
        } catch (err) {
          if (err instanceof WorkspaceAuthError) setWorkspaceToken(null);
          const msg = err instanceof Error ? err.message : 'ซิงก์ Google Sheets ไม่สำเร็จ';
          showToast(msg, 'error');
        }
      },
    });
  };

  // Admin: update ALL user profile fields (name, email, dept, role, active) and optional app password
  const handleUpdateUser = async (
    uid: string,
    patch: Pick<UserProfile, 'displayName' | 'email' | 'role' | 'department' | 'active'>,
    newPassword?: string,
  ) => {
    if (!firebaseUser || !isBootAdmin) return;
    const isTargetRoot = uid === firebaseUser.uid;
    try {
      const cleanedDisplayName = patch.displayName.trim().slice(0, VALIDATION.DISPLAY_NAME_MAX);
      const cleanedEmail = patch.email.trim().slice(0, VALIDATION.EMAIL_MAX);
      const safeRole: UserProfile['role'] = isTargetRoot
        ? 'admin'
        : patch.role === 'admin'
          ? 'staff'
          : patch.role;
      const safeActive = isTargetRoot ? true : patch.active;

      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        ...(cleanedDisplayName ? { displayName: cleanedDisplayName } : {}),
        ...(cleanedEmail ? { email: cleanedEmail } : {}),
        role: safeRole,
        department: patch.department.trim().slice(0, VALIDATION.DEPT_MAX),
        active: safeActive,
        ...(newPassword ? { hasAppPassword: true } : {}),
        updatedAt: serverTimestamp(),
      });

      if (newPassword) {
        const { passwordSalt, passwordHash } = await createSaltedPasswordRecord(newPassword);
        const adminName = (
          profile?.displayName || firebaseUser.displayName || firebaseUser.email || 'Admin'
        ).slice(0, VALIDATION.DISPLAY_NAME_MAX);
        batch.set(doc(db, 'userSecrets', uid), {
          uid,
          passwordSalt,
          passwordHash,
          updatedByUid: firebaseUser.uid,
          updatedByName: adminName,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      if (newPassword && isTargetRoot) {
        setAppPasswordUnlocked(true);
        setAdminSessionUnlocked(true);
      }
      showToast('อัปเดตข้อมูลและสิทธิ์ผู้ใช้งานเรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  // Admin: set/reset salted SHA-256 StockPulse app access password for any user
  const handleSetUserPassword = async (uid: string, newPassword: string) => {
    if (!firebaseUser || !isAdmin) return;
    const { passwordSalt, passwordHash } = await createSaltedPasswordRecord(newPassword);
    const adminName = (profile?.displayName || firebaseUser.displayName || firebaseUser.email || 'Admin').slice(0, VALIDATION.DISPLAY_NAME_MAX);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'userSecrets', uid), {
        uid,
        passwordSalt,
        passwordHash,
        updatedByUid: firebaseUser.uid,
        updatedByName: adminName,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', uid), {
        hasAppPassword: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      if (uid === firebaseUser.uid) {
        setAppPasswordUnlocked(true);
      }
      showToast('ตั้งรหัสผ่านเข้าใช้งานเรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `userSecrets/${uid}`);
    }
  };

  // Admin: remove app password requirement for a user
  const handleClearUserPassword = async (uid: string) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'userSecrets', uid));
      batch.update(doc(db, 'users', uid), {
        hasAppPassword: false,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast('ยกเลิกรหัสผ่านเพิ่มเติมของผู้ใช้เรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `userSecrets/${uid}`);
    }
  };

  // Admin: save settings
  const handleSaveSettings = async (next: Omit<AppSettings, 'updatedAt' | 'updatedBy'>) => {
    if (!firebaseUser || !isAdmin) return;
    try {
      await setDoc(doc(db, 'settings', 'app'), {
        ...next,
        updatedBy: (profile?.displayName || firebaseUser.email || 'Admin').slice(0, VALIDATION.DISPLAY_NAME_MAX),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/app');
    }
  };

  // Loading auth gate
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-600">กำลังตรวจสอบสิทธิ์การเข้าสู่ระบบ...</div>
      </div>
    );
  }

  // Signed-out landing (never fake seed dashboard data)
  if (needsAuth || !firebaseUser) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        signingInMode={signingInMode}
        notice={authNotice}
      />
    );
  }

  // Suspended user screen
  if (!isBootAdmin && profile && !profile.active) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
          <h1 className="text-lg font-bold text-slate-900">บัญชีนี้ถูกระงับสิทธิ์การใช้งาน</h1>
          <p className="mt-2 text-sm text-slate-600">
            กรุณาติดต่อผู้ดูแลระบบเพื่อเปิดใช้งานบัญชี ({firebaseUser.email})
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-6 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            ออกจากระบบ
          </button>
        </div>
      </div>
    );
  }

  // Optional App Password Gate if Admin configured an access password for this user
  if (requiresAppPasswordGate) {
    return (
      <AppPasswordLockModal
        userName={profile?.displayName || firebaseUser.displayName || 'ผู้ใช้งาน'}
        userEmail={firebaseUser.email ?? ''}
        onVerify={handleVerifyAppPassword}
        onLogout={handleLogout}
      />
    );
  }

  const navItems: { id: AppView; label: string; icon: typeof BarChart3; visible: boolean }[] = [
    {
      id: 'admin',
      label: 'Admin Panel',
      icon: ShieldCheck,
      visible: isAdmin && adminSessionUnlocked,
    },
    {
      id: 'withdraw',
      label: isAdmin ? 'รับเข้า / เบิกออก' : 'เบิกออกสินค้า',
      icon: isAdmin ? ArrowLeftRight : ArrowUpRight,
      visible: true,
    },
    { id: 'dashboard', label: isAdmin ? 'แดชบอร์ดเรียลไทม์' : 'สรุปยอดคงเหลือ', icon: BarChart3, visible: true },
    { id: 'inventory', label: isAdmin ? 'คลังสินค้า (Stock)' : 'ดูยอดสินค้าทั้งหมด', icon: Package, visible: true },
    { id: 'reports', label: 'รายงาน KPI & ส่งออก', icon: FileBarChart2, visible: isAdmin },
  ];

  const viewTitle: Record<AppView, string> = {
    withdraw: isAdmin ? 'โหมดรับเข้า / เบิกออก / ปรับยอดสินค้า' : 'โหมดเบิกออกสินค้า (Stock-Out)',
    dashboard: isAdmin ? 'ภาพรวมคลังสินค้าเรียลไทม์' : 'สรุปยอดสินค้าคงเหลือ',
    inventory: isAdmin ? 'รายการสินค้าในคลังทั้งหมด' : 'ดูยอดสินค้าคงเหลือทั้งหมด',
    reports: 'รายงาน KPI ผู้บริหารและวิเคราะห์ค่าใช้จ่าย',
    admin: 'ระบบหลังบ้าน Admin Panel (แก้ไขและดูได้ทุกอย่าง)',
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-[248px] shrink-0 bg-white border-r border-slate-200 flex-col sticky top-0 h-screen">
        <div className="h-16 px-6 border-b border-slate-200 flex items-center">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            StockPulse
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="px-2">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {profile?.displayName || firebaseUser.displayName || firebaseUser.email}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {isAdmin ? getRoleLabel('admin') : 'สิทธิ์: เบิกออก / ดูยอดเท่านั้น'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            ออกจากระบบ
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-50 w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-slate-900">StockPulse</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems
                .filter((item) => item.visible)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveView(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                        active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                ออกจากระบบ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดเมนูนำทาง"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 truncate">{viewTitle[activeView]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isAdmin && alertCounts.total > 0 && (
              <button
                type="button"
                onClick={() => handleSendStockAlertEmail(alertCounts.out.length > 0 ? 'out' : 'all_attention')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap cursor-pointer"
                title="ดูและส่งอีเมลแจ้งเตือนสินค้า"
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">แจ้งเตือน</span>
                <span className="font-mono font-bold tabular-nums">{alertCounts.total}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMovementInitialProductId(null);
                setMovementInitialType(isAdmin ? 'IN' : 'OUT');
                setMovementModalOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                isAdmin ? 'bg-teal-700 hover:bg-teal-800' : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              {isAdmin ? <ArrowLeftRight className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
              {isAdmin ? 'บันทึกสต็อก' : 'เบิกออกสินค้า'}
            </button>
          </div>
        </header>

        {/* Daily Report Reminder Banner (Admin only) */}
        {dailyReportDue && isAdmin && (
          <div className="mx-4 sm:mx-6 mt-4 bg-slate-900 text-white rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
            <div className="text-xs sm:text-sm">
              ถึงเวลาส่งรายงานสรุปยอดสินค้าประจำวัน ({settings.dailyReportTime} น.) ผ่าน Gmail แล้ว
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDailyReportDue(false)}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                ภายหลัง
              </button>
              <button
                type="button"
                onClick={() => handleSendDailySummaryEmail()}
                className="px-3.5 py-1.5 text-xs font-semibold bg-white text-slate-900 rounded-lg hover:bg-slate-100 whitespace-nowrap cursor-pointer"
              >
                ตรวจสอบและส่งรายงาน
              </button>
            </div>
          </div>
        )}

        {/* Active View Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeView === 'withdraw' && (
            <WithdrawView
              products={products}
              movements={movements}
              currentUserId={firebaseUser.uid}
              currentUserName={profile?.displayName || firebaseUser.displayName || firebaseUser.email || 'ผู้ใช้งาน'}
              isAdmin={isAdmin}
              onSubmitMovement={handleRecordMovement}
            />
          )}

          {activeView === 'dashboard' && (
            <DashboardView
              products={products}
              movements={movements}
              loading={loadingData}
              userRole={effectiveRole}
              onAddProduct={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              onQuickMove={(productId, type) => {
                setMovementInitialProductId(productId);
                setMovementInitialType(isAdmin ? type : 'OUT');
                setMovementModalOpen(true);
              }}
              onSendStockAlertEmail={(mode) => handleSendStockAlertEmail(mode)}
              onSeedStarterData={handleSeedStarterData}
              seeding={seeding}
            />
          )}

          {activeView === 'inventory' && (
            <InventoryView
              products={products}
              userRole={effectiveRole}
              onAddProduct={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              onEditProduct={(p) => {
                setEditingProduct(p);
                setProductModalOpen(true);
              }}
              onDeleteProduct={handleDeleteProduct}
              onQuickMove={(productId, type) => {
                setMovementInitialProductId(productId);
                setMovementInitialType(isAdmin ? type : 'OUT');
                setMovementModalOpen(true);
              }}
            />
          )}

          {activeView === 'reports' && isAdmin && (
            <ReportsView
              products={products}
              movements={movements}
              settings={settings}
              userRole={effectiveRole}
              hasWorkspaceToken={Boolean(workspaceToken)}
              onReconnectGoogle={() => {
                void handleReconnectGoogle();
              }}
              onSendDailySummaryEmail={handleSendDailySummaryEmail}
              onSyncGoogleSheet={handleSyncGoogleSheet}
            />
          )}

          {activeView === 'admin' && isAdmin && adminSessionUnlocked && (
            <AdminView
              products={products}
              movements={movements}
              users={usersList}
              loginLogs={loginLogs}
              settings={settings}
              reportLogs={reportLogs}
              currentUserId={firebaseUser.uid}
              userRole={effectiveRole}
              onAddProduct={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              onEditProduct={(p) => {
                setEditingProduct(p);
                setProductModalOpen(true);
              }}
              onDeleteProduct={handleDeleteProduct}
              onQuickMove={(productId, type) => {
                setMovementInitialProductId(productId);
                setMovementInitialType(type);
                setMovementModalOpen(true);
              }}
              onUpdateUser={handleUpdateUser}
              onSetUserPassword={handleSetUserPassword}
              onClearUserPassword={handleClearUserPassword}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {isAdmin && (
        <ProductFormModal
          open={productModalOpen}
          editingProduct={editingProduct}
          categories={categories}
          onClose={() => {
            setProductModalOpen(false);
            setEditingProduct(null);
          }}
          onSubmit={handleSaveProduct}
        />
      )}

      <StockMovementModal
        open={movementModalOpen}
        products={products}
        initialProductId={movementInitialProductId}
        initialType={isAdmin ? movementInitialType : 'OUT'}
        allowAllTypes={isAdmin}
        onClose={() => setMovementModalOpen(false)}
        onSubmit={handleRecordMovement}
      />

      <ConfirmModal
        state={confirmState}
        onClose={() => setConfirmState(null)}
      />

      {isBootAdmin && (
        <AdminAccessModal
          open={adminAccessModalOpen}
          mode={profile?.hasAppPassword ? 'verify' : 'setup'}
          userEmail={firebaseUser.email ?? 'sarawut193543@gmail.com'}
          currentUsername={profile?.displayName || 'Sarawut'}
          onSetup={handleSetupAdminCredentials}
          onVerify={handleVerifyAdminCredentials}
          onCancel={() => {
            setAdminAccessModalOpen(false);
            if (activeView === 'admin' && !adminSessionUnlocked) {
              setActiveView('dashboard');
            }
          }}
        />
      )}

      {/* Toast feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium max-w-sm no-print ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : toast.tone === 'warning'
                ? 'bg-amber-600 text-white border-amber-700'
                : 'bg-slate-900 text-white border-slate-800'
          }`}
          role="status"
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StockPulseApp />
    </ErrorBoundary>
  );
}
