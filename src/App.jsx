import React, { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router";
import { Toaster } from 'react-hot-toast';
import ScrollToTop from "./components/ScrollToTop";
import useAffiliateTracker from "./hooks/useAffiliateTracker";
import RouteStyles from "./styles/RouteStyles";
import { getPendingGoogleRedirectIntent } from "./utils/googleAuthRedirectState";
import { isCourseEditorPath } from './utils/courseEditorRoute';

/** Chunk riêng: không cần trên funnel hideChrome hoặc tách Meta khỏi entry (giảm JS đầu tải / “unused”). */
const Footer = lazy(() => import("./components/Footer"));
const FacebookPixelTracker = lazy(() => import("./components/FacebookPixelTracker"));

/** Lazy: gói Firebase/layout admin — không tải trên funnel / khách không vào admin. */
const Header = lazy(() => import("./components/Header"));
const BottomNav = lazy(() => import("./components/BottomNav"));
const AdminRoute = lazy(() => import("./components/AdminRoute"));
const AdminLayout = lazy(() => import("./layouts/AdminLayout"));

// Lazy Loaded Pages
const Home = lazy(() => import("./pages/Home"));
const DanhThucLongBietOn = lazy(() => import("./landing-templates/danh-thuc-long-biet-on/DanhThucLongBietOn"));
const AdminCommunityRegistrations = lazy(() => import("./pages/admin/AdminCommunityRegistrations"));
const GioiThieu = lazy(() => import("./pages/GioiThieu"));
const DaoTao = lazy(() => import("./pages/DaoTao"));
const Testimonials = lazy(() => import("./pages/Testimonials"));
const Recruitment = lazy(() => import("./pages/Recruitment"));
const RecruitmentDetail = lazy(() => import("./pages/RecruitmentDetail"));
const CourseList = lazy(() => import("./pages/CourseList"));
const CourseDetail = lazy(() => import("./pages/CourseDetail"));
const InstructorProfile = lazy(() => import("./pages/InstructorProfile"));
const MyCourses = lazy(() => import("./pages/MyCourses"));
const CoursePlayer = lazy(() => import("./pages/CoursePlayer"));
const CourseTaiLieu = lazy(() => import("./pages/CourseTaiLieu"));
const CourseGhiChep = lazy(() => import("./pages/CourseGhiChep"));
const Register = lazy(() => import("./pages/Register"));
const Checkout = lazy(() => import("./pages/Checkout"));
const OrderSuccess = lazy(() => import("./pages/OrderSuccess"));
const Profile = lazy(() => import("./pages/Profile"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const LandingPageViewer = lazy(() => import("./pages/LandingPageViewer"));
const AffiliatePortal = lazy(() => import("./pages/AffiliatePortal"));
const ThoiMien = lazy(() => import("./pages/ThoiMien"));

// Landing Templates
/** Import trực tiếp — tránh barrel landing-templates kéo cả registry vào chunk */
const KhoiThongDongTien = lazy(() => import("./landing-templates/khoi-thong-dong-tien"));
const KhoiThongDongTienLeader = lazy(() =>
  import("./landing-templates/khoi-thong-dong-tien/KhoiThongDongTienLeader")
);
const KhoiThongDongTienThuongHieu = lazy(() =>
  import("./landing-templates/khoi-thong-dong-tien-thuonghieu")
);
const CamOnKhoiThong = lazy(() => import("./landing-templates/khoi-thong-dong-tien/CamOnKhoiThong"));
const BiMatLuatHapDan = lazy(() => import("./landing-templates/bi-mat-luat-hap-dan/BiMatLuatHapDan"));
const LuatHapDan = lazy(() => import("./pages/landingpage/LuatHapDan"));
const VutTocMucTieu = lazy(() => import("./pages/landingpage/VutTocMucTieu"));
const MongCoaching = lazy(() => import("./pages/about/MongCoaching"));
const NguyenMongThanh = lazy(() => import("./pages/about/NguyenMongThanh"));
const LinkBio = lazy(() => import("./pages/LinkBio"));
const MediaShare = lazy(() => import("./pages/MediaShare"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Admin Pages
const AdminLogin = lazy(() => import("./pages/admin/Login"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminBanners = lazy(() => import("./pages/admin/AdminBanners"));
const AdminCourses = lazy(() => import("./pages/admin/AdminCourses"));
const AdminCategories = lazy(() => import("./pages/admin/AdminCategories"));
const AdminOrders = lazy(() => import("./pages/admin/AdminOrders"));
const AdminReviews = lazy(() => import("./pages/admin/AdminReviews"));
const AdminStudents = lazy(() => import("./pages/admin/AdminStudents"));
const AdminDataAds = lazy(() => import("./pages/admin/AdminDataAds"));
const AdminInstructors = lazy(() => import("./pages/admin/AdminInstructors"));
const AdminRecruitment = lazy(() => import("./pages/admin/AdminRecruitment"));
const AdminTestimonials = lazy(() => import("./pages/admin/AdminTestimonials"));
const AdminLandings = lazy(() => import("./pages/admin/AdminLandings"));
const AdminReferralCustomers = lazy(() => import("./pages/admin/AdminReferralCustomers"));
const AdminLandingBuilder = lazy(() => import("./pages/admin/landing-builder/AdminLandingBuilder"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));
const AdminCoupons = lazy(() => import("./pages/admin/AdminCoupons"));
const AdminStorage = lazy(() => import("./pages/admin/AdminStorage"));
const AdminAffiliates = lazy(() => import("./pages/admin/AdminAffiliates"));
const AdminHypnosis = lazy(() => import("./pages/admin/AdminHypnosis"));
const GoogleRedirectCompletion = lazy(() => import("./components/GoogleRedirectCompletion"));

const PageLoader = () => (
  <div className="flex h-[60vh] w-full items-center justify-center">
    <div className="relative h-12 w-12">
      <div className="absolute inset-0 rounded-full border-4 border-slate-100" />
      <div className="absolute inset-0 animate-spin rounded-full border-4 border-red-700 border-t-transparent" />
    </div>
  </div>
);

const HomeEntry = () => {
  const { search, hash } = useLocation();
  const [showHome, setShowHome] = React.useState(null);

  React.useEffect(() => {
    let active = true;
    import("./utils/menuConfigService")
      .then(({ getMenuConfig }) => getMenuConfig())
      .then((config) => {
        if (active) setShowHome(config.showHome !== false);
      })
      .catch(() => {
        if (active) setShowHome(false);
      });
    return () => { active = false; };
  }, []);

  if (showHome === null) return <PageLoader />;
  return showHome ? <Home /> : <Navigate to={{ pathname: "/khoa-hoc", search, hash }} replace />;
};

const AppShell = () => {
  const location = useLocation();
  useAffiliateTracker();
  const isPlayerRoute = location.pathname.startsWith('/bai-giang/');
  const hideChromePaths = [
    "/dao-tao/21-ngay-long-biet-on",
    "/dao-tao/khoi-thong-dong-tien",
    "/dao-tao/luat-hap-dan",
    "/dao-tao/vut-toc-muc-tieu",
    "/dao-tao/chinh-phuc-muc-tieu",
    "/landing",
    "/cam-on-khoi-thong",
    "/dao-tao/bi-mat-luat-hap-dan",
    "/mongcoaching",
  ];
  const hideChrome = isCourseEditorPath(location.pathname) || hideChromePaths.some((path) =>
    location.pathname.startsWith(path)
  );

  return (
    <div className={hideChrome ? "" : "min-h-screen flex flex-col bg-white"}>
      {getPendingGoogleRedirectIntent() && (
        <Suspense fallback={null}>
          <GoogleRedirectCompletion />
        </Suspense>
      )}
      {!hideChrome && !isPlayerRoute && (
        <Suspense fallback={null}>
          {location.pathname.startsWith("/admin") ? (
            <div className="hidden lg:block">
              <Header />
            </div>
          ) : (
            <Header />
          )}
        </Suspense>
      )}
      <main className={hideChrome ? "" : "flex-1"}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Landing / Checkout Simple Routes */}
            <Route path="/dao-tao/21-ngay-long-biet-on" element={<DanhThucLongBietOn />} />
            <Route path="/dao-tao/khoi-thong-dong-tien" element={<KhoiThongDongTien targetFunnel="ads" source_key="1768973703248" />} />
            <Route path="/dao-tao/khoi-thong-dong-tien-leader" element={<KhoiThongDongTienLeader />} />
            <Route path="/dao-tao/khoi-thong-dong-tien-thuonghieu" element={<KhoiThongDongTienThuongHieu targetFunnel="thuonghieu" source_key="thuonghieu_web" />} />
            <Route path="/cam-on-khoi-thong" element={<CamOnKhoiThong />} />
            <Route path="/dao-tao/bi-mat-luat-hap-dan" element={<BiMatLuatHapDan />} />
            <Route path="/dao-tao/luat-hap-dan" element={<LuatHapDan />} />
            <Route path="/dao-tao/vut-toc-muc-tieu" element={<VutTocMucTieu />} />
            <Route path="/dao-tao/chinh-phuc-muc-tieu" element={<VutTocMucTieu />} />
            <Route path="/landing/:templateId" element={<LandingPageViewer />} />
            <Route path="/thanh-toan/cart" element={<Navigate to="/khoa-hoc" replace />} />
            <Route path="/thanh-toan/:courseId" element={<Checkout />} />
            <Route path="/mongcoaching" element={<LinkBio />} />
            <Route path="/xem/:fileId" element={<MediaShare />} />
            
            {/* Standard Routes */}
            <Route path="/" element={<HomeEntry />} />
            <Route path="/gioi-thieu" element={<GioiThieu />} />
            <Route path="/dao-tao" element={<DaoTao />} />
            <Route path="/gioi-thieu/mong-coaching" element={<MongCoaching />} />
            <Route path="/gioi-thieu/nguyen-mong-thanh" element={<NguyenMongThanh />} />
            <Route path="/thoi-mien" element={<ThoiMien />} />
            <Route path="/thoi-mien-cua-toi" element={<ThoiMien isPurchasedOnly={true} />} />
            <Route path="/cam-nhan/:category?" element={<Testimonials />} />
            <Route path="/tuyen-dung" element={<Recruitment />} />
            <Route path="/tuyen-dung/:slug" element={<RecruitmentDetail />} />
            <Route path="/khoa-hoc" element={<CourseList />} />
            <Route path="/khoa-hoc/:slug" element={<CourseDetail />} />
            <Route path="/giang-vien/:id" element={<InstructorProfile />} />
            <Route path="/khoa-hoc-cua-toi" element={<MyCourses />} />
            <Route path="/bai-giang/:courseId" element={<CoursePlayer />} />
            <Route path="/tai-lieu/:courseId" element={<CourseTaiLieu />} />
            <Route path="/ghi-chep/:courseId" element={<CourseGhiChep />} />
            <Route path="/dang-ky" element={<Register />} />
            <Route path="/chinh-sach-bao-mat" element={<PrivacyPolicy />} />
            <Route path="/gio-hang" element={<Navigate to="/khoa-hoc" replace />} />
            <Route path="/cart" element={<Navigate to="/khoa-hoc" replace />} />
            <Route path="/lich-su-don-hang" element={<Navigate to="/khoa-hoc" replace />} />
            <Route path="/orders" element={<Navigate to="/khoa-hoc" replace />} />
            <Route path="/dat-hang-thanh-cong/:orderId" element={<OrderSuccess />} />
            <Route path="/ca-nhan" element={<Profile />} />
            <Route path="/affiliate" element={<AffiliatePortal />} />
            <Route path="/cong-tac-vien" element={<AffiliatePortal />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            
            {/* Admin Routes */}
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route
              path="/admin/*"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AdminRoute>
                    <Suspense fallback={null}>
                      <AdminLayout />
                    </Suspense>
                  </AdminRoute>
                </Suspense>
              }
            >
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="banners" element={<AdminBanners />} />
              <Route path="courses" element={<AdminCourses />} />
              <Route path="courses/new" element={<AdminCourses />} />
              <Route path="courses/:courseId/edit" element={<AdminCourses />} />
              <Route path="hypnosis" element={<AdminHypnosis />} />
              <Route path="categories" element={<AdminCategories />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="reviews" element={<AdminReviews />} />
              <Route path="students" element={<AdminStudents />} />
              <Route path="community-registrations" element={<AdminCommunityRegistrations />} />
              <Route path="data-ads" element={<AdminDataAds />} />
              <Route path="referral-customers" element={<AdminReferralCustomers />} />
              <Route path="instructors" element={<AdminInstructors />} />
              <Route path="recruitment" element={<AdminRecruitment />} />
              <Route path="testimonials" element={<AdminTestimonials />} />
              <Route path="landings" element={<AdminLandings />} />
              <Route path="landing-builder" element={<AdminLandingBuilder />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="coupons" element={<AdminCoupons />} />
              <Route path="storage" element={<AdminStorage />} />
              <Route path="affiliates" element={<AdminAffiliates />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {!hideChrome && (
        <>
          {!isPlayerRoute && !location.pathname.startsWith('/admin') && (
            <Suspense fallback={null}>
              <BottomNav />
            </Suspense>
          )}
          {!isPlayerRoute && !location.pathname.startsWith('/admin') && (
            <Suspense fallback={null}>
              <Footer />
            </Suspense>
          )}
        </>
      )}
    </div>
  );
};

export function AppContent() {
  return (
    <>
      <Suspense fallback={null}>
        <FacebookPixelTracker />
      </Suspense>
      <ScrollToTop />
      <RouteStyles><AppShell /></RouteStyles>
      <Toaster position="top-center" />
    </>
  );
}

function App() {
  return <BrowserRouter><AppContent /></BrowserRouter>;
}

export default App;
