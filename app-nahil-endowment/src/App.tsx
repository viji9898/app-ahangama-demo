import './App.css'
import { Route, Routes } from 'react-router-dom'
import AdminApplicationPage from './AdminApplicationPage'
import AdminApplicationsPage from './AdminApplicationsPage'
import AdminRoute from './AdminRoute'
import AdminSignInPage from './AdminSignInPage'
import AdminUsersPage from './AdminUsersPage'
import ApplicationReviewPage from './ApplicationReviewPage'
import ApplicationConfirmationPage from './ApplicationConfirmationPage'
import ApplicantDashboardPage from './ApplicantDashboardPage'
import ApplicantRoute from './ApplicantRoute'
import ChildDetailsPage from './ChildDetailsPage'
import DocumentUploadsPage from './DocumentUploadsPage'
import DeclarationPage from './DeclarationPage'
import EligibilityPage from './EligibilityPage'
import GuardianDetailsPage from './GuardianDetailsPage'
import NewApplicationPage from './NewApplicationPage'
import SignInPage from './SignInPage'
import StreamDetailsPage from './StreamDetailsPage'

import { PublicPage, SiteHeader, SiteFooter } from './PublicPages'
import { useLocation } from 'react-router-dom'

function App() {
  const { pathname } = useLocation()
  const publicSite = !pathname.startsWith('/admin')
  return (
    <>
    {publicSite && <SiteHeader />}
    <Routes>
      <Route path="/" element={<PublicPage page="home" />} />
      <Route path="/apply" element={<PublicPage page="apply" />} />
      <Route path="/about" element={<PublicPage page="about" />} />
      <Route path="/what-we-support" element={<PublicPage page="support" />} />
      <Route path="/how-to-apply" element={<PublicPage page="how" />} />
      <Route path="/founder" element={<PublicPage page="founder" />} />
      <Route path="/contact" element={<PublicPage page="contact" />} />
      <Route path="/privacy" element={<PublicPage page="privacy" />} />
      <Route path="/apply/eligibility" element={<EligibilityPage />} />
      <Route path="/apply/sign-in" element={<SignInPage />} />
      <Route path="/admin/sign-in" element={<AdminSignInPage />} />
      <Route element={<AdminRoute />}>
        <Route
          path="/admin"
          element={<AdminApplicationsPage />}
        />
        <Route
          path="/admin/applications"
          element={<AdminApplicationsPage />}
        />
        <Route
          path="/admin/applications/:applicationId"
          element={<AdminApplicationPage />}
        />
        <Route path="/admin/users" element={<AdminUsersPage />} />
      </Route>
      <Route element={<ApplicantRoute />}>
        <Route path="/apply/dashboard" element={<ApplicantDashboardPage />} />
        <Route path="/apply/new" element={<NewApplicationPage />} />
        <Route
          path="/apply/application/:applicationId/child"
          element={<ChildDetailsPage />}
        />
        <Route
          path="/apply/application/:applicationId/guardian"
          element={<GuardianDetailsPage />}
        />
        <Route
          path="/apply/application/:applicationId/stream"
          element={<StreamDetailsPage />}
        />
        <Route
          path="/apply/application/:applicationId/documents"
          element={<DocumentUploadsPage />}
        />
        <Route
          path="/apply/application/:applicationId/review"
          element={<ApplicationReviewPage />}
        />
        <Route
          path="/apply/application/:applicationId/declaration"
          element={<DeclarationPage />}
        />
        <Route
          path="/apply/application/:applicationId/confirmation"
          element={<ApplicationConfirmationPage />}
        />
      </Route>
    </Routes>
    {publicSite && <SiteFooter />}
    </>
  )
}

export default App
