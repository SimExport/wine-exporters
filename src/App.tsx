import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import ProtectedRoute from "@/components/ProtectedRoute";
import DashboardLayout from "@/components/DashboardLayout";
import AdminRoute from "@/components/AdminRoute";
import LandingPage from "./pages/LandingPage";
import { BrandLoading } from "@/components/BrandLoading";
import Auth from "./pages/Auth";
import DemoRequest from "./pages/DemoRequest";
import SpotVideoPage from "./pages/SpotVideoPage";
import SubmitOpportunity from "./pages/SubmitOpportunity";
import MarketAnalysis from "./pages/MarketAnalysis";
import MarketAnalysisResult from "./pages/MarketAnalysisResult";
import Discover from "./pages/Discover";
import Dashboard from "./pages/Dashboard";
import DomainProfile from "./pages/DomainProfile";
import Profile from "./pages/Profile";
import Campaigns from "./pages/Campaigns";
import CreateCampaign from "./pages/CreateCampaign";
import CampaignDetail from "./pages/CampaignDetail";
import Importers from "./pages/Importers";
import Settings from "./pages/Settings";
import ProspectDetail from "./pages/ProspectDetail";
import CRM from "./pages/CRM";
import AdminCampaigns from "./pages/AdminCampaigns";
import AdminInvitations from "./pages/AdminInvitations";
import AdminSourcing from "./pages/AdminSourcing";
import AdminUsers from "./pages/AdminUsers";
import AdminUserProfile from "./pages/AdminUserProfile";
import AdminOpportunities from "./pages/AdminOpportunities";
import AdminMarketAnalyses from "./pages/AdminMarketAnalyses";
import AdminSystemHealth from "./pages/AdminSystemHealth";
import Opportunities from "./pages/Opportunities";
import SourcingRequests from "./pages/SourcingRequests";
import SetPassword from "./pages/SetPassword";
import ResetPassword from "./pages/ResetPassword";
import ForgotPassword from "./pages/ForgotPassword";
import Billing from "./pages/Billing";
import Roadmap from "./pages/Roadmap";
import Help from "./pages/Help";
import Resources from "./pages/Resources";
import ResourcesLayout from "@/components/resources/ResourcesLayout";
import ResourceArticlePage from "./pages/ResourceArticlePage";
import AdminSeoArticles from "./pages/AdminSeoArticles";
import FirstEmailImporter from "./pages/resources/FirstEmailImporter";
import CampaignFollowUp from "./pages/resources/CampaignFollowUp";
import FirstEmailAttachments from "./pages/resources/FirstEmailAttachments";
import FollowUpStructure from "./pages/resources/FollowUpStructure";
import FollowUpTemplates from "./pages/resources/FollowUpTemplates";
import RespondOpportunity from "./pages/resources/RespondOpportunity";
import SendSamples from "./pages/resources/SendSamples";
import TastingFollowUp from "./pages/resources/TastingFollowUp";
import GettingStarted from "./pages/resources/GettingStarted";
import CampaignInterestForm from "./pages/CampaignInterestForm";
import OAuthConsent from "./pages/OAuthConsent";
import McpConsent, { McpConnections } from "./pages/McpConsent";
import NotFound from "./pages/NotFound";
import PublicDirectory from "./pages/PublicDirectory";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import { PremiumGate, TrialHomeRedirect, TrialReadonly } from "@/components/trial/TrialGate";

const queryClient = new QueryClient();

// Component to handle authenticated routes - redirects to dashboard if logged in
const AuthenticatedApp = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <BrandLoading />
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <LandingPage />;
};

type RouterComponent = (props: { children?: ReactNode }) => JSX.Element | null;

/** `Router` is injectable so the directory prerender can render the same tree with a StaticRouter. */
const App = ({ Router = BrowserRouter as RouterComponent }: { Router?: RouterComponent }) => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <Router>
          <Routes>
            <Route path="/" element={<AuthenticatedApp />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/set-password" element={<SetPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/login" element={<Navigate to="/auth" replace />} />
            <Route path="/demande-demo" element={<DemoRequest />} />
            <Route path="/video" element={<SpotVideoPage />} />
            <Route path="/submit-opportunity" element={<SubmitOpportunity />} />
            <Route path="/publier-opportunite" element={<SubmitOpportunity />} />
            <Route path="/annuaire" element={<PublicDirectory />} />
            <Route path="/annuaire.html" element={<PublicDirectory />} />
            <Route path="/annuaire/:country" element={<PublicDirectory />} />
            <Route path="/annuaire/:country/:slug" element={<PublicDirectory />} />
            <Route path="/confidentialite" element={<PrivacyPolicy />} />
            <Route path="/decouvrir" element={<Discover />} />
            <Route path="/market-analysis" element={<MarketAnalysis />} />
            <Route path="/market-analysis/result/:id" element={<MarketAnalysisResult />} />
            <Route path="/interest/:campaignId" element={<CampaignInterestForm />} />
            <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
            <Route path="/mcp/consent" element={<McpConsent />} />
            <Route path="/mcp/connections" element={<McpConnections />} />
            <Route path="/demo" element={<Navigate to="/demande-demo" replace />} />
            <Route
              path="/register"
              element={<Navigate to="/demande-demo" replace state={{ fromRegister: true }} />}
            />
            <Route
              path="/signup"
              element={<Navigate to="/demande-demo" replace state={{ fromRegister: true }} />}
            />
            <Route path="/dashboard" element={<DashboardLayout><TrialHomeRedirect><Dashboard /></TrialHomeRedirect></DashboardLayout>} />
            <Route path="/profile" element={<DashboardLayout><Profile /></DashboardLayout>} />
            <Route path="/campaigns" element={<DashboardLayout><PremiumGate feature="campaigns"><Campaigns /></PremiumGate></DashboardLayout>} />
            <Route path="/campaigns/:id" element={<DashboardLayout><PremiumGate feature="campaigns"><CampaignDetail /></PremiumGate></DashboardLayout>} />
            <Route path="/create-campaign" element={<DashboardLayout><PremiumGate feature="campaigns"><CreateCampaign /></PremiumGate></DashboardLayout>} />
            <Route path="/importers" element={<DashboardLayout><PremiumGate feature="importers"><Importers /></PremiumGate></DashboardLayout>} />
            <Route path="/settings" element={<DashboardLayout><Settings /></DashboardLayout>} />
            <Route path="/prospects" element={<Navigate to="/pipeline" replace />} />
            <Route path="/prospects/:id" element={<DashboardLayout><TrialReadonly><ProspectDetail /></TrialReadonly></DashboardLayout>} />
            <Route path="/pipeline" element={<DashboardLayout><CRM /></DashboardLayout>} />
            <Route path="/crm" element={<Navigate to="/pipeline" replace />} />
            <Route path="/billing" element={<DashboardLayout><Billing /></DashboardLayout>} />
            <Route path="/roadmap" element={<DashboardLayout><Roadmap /></DashboardLayout>} />
            <Route path="/help" element={<DashboardLayout><Help /></DashboardLayout>} />
            <Route path="/ressources" element={<ResourcesLayout><Resources /></ResourcesLayout>} />
            <Route path="/ressources/bien-demarrer" element={<DashboardLayout><GettingStarted /></DashboardLayout>} />
            <Route path="/ressources/premier-email-importateur" element={<DashboardLayout><FirstEmailImporter /></DashboardLayout>} />
            <Route path="/ressources/suivi-campagne-wineexporters" element={<DashboardLayout><CampaignFollowUp /></DashboardLayout>} />
            <Route path="/ressources/documents-premier-email" element={<DashboardLayout><FirstEmailAttachments /></DashboardLayout>} />
            <Route path="/ressources/structurer-relances" element={<DashboardLayout><FollowUpStructure /></DashboardLayout>} />
            <Route path="/ressources/modeles-relance" element={<DashboardLayout><FollowUpTemplates /></DashboardLayout>} />
            <Route path="/ressources/repondre-opportunite" element={<DashboardLayout><RespondOpportunity /></DashboardLayout>} />
            <Route path="/ressources/envoi-echantillons" element={<DashboardLayout><SendSamples /></DashboardLayout>} />
            <Route path="/ressources/relance-apres-degustation" element={<DashboardLayout><TastingFollowUp /></DashboardLayout>} />
            <Route path="/ressources/:slug" element={<ResourcesLayout><ResourceArticlePage /></ResourcesLayout>} />
            <Route path="/admin/ressources" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminSeoArticles />
                </AdminRoute>
              </DashboardLayout>
            } />
            <Route path="/recherches" element={<DashboardLayout><PremiumGate feature="sourcing"><SourcingRequests /></PremiumGate></DashboardLayout>} />
            <Route path="/opportunites" element={<DashboardLayout><PremiumGate feature="opportunities"><Opportunities /></PremiumGate></DashboardLayout>} />
            <Route path="/admin/campaigns" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminCampaigns />
                </AdminRoute>
              </DashboardLayout>
            } />
            <Route path="/admin/recherches" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminSourcing />
                </AdminRoute>
              </DashboardLayout>
            } />
            <Route path="/admin/invitations" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminInvitations />
                </AdminRoute>
              </DashboardLayout>
            } />
            <Route path="/admin/users" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminUsers />
                </AdminRoute>
              </DashboardLayout>
            } />
            <Route path="/admin/opportunites" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminOpportunities />
                </AdminRoute>
              </DashboardLayout>
            } />
            <Route path="/admin/market-analyses" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminMarketAnalyses />
                </AdminRoute>
              </DashboardLayout>
            } />
            <Route path="/admin/system-health" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminSystemHealth />
                </AdminRoute>
              </DashboardLayout>
            } />
            <Route path="/admin/users/:userId" element={
              <DashboardLayout>
                <AdminRoute>
                  <AdminUserProfile />
                </AdminRoute>
              </DashboardLayout>
            } />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Router>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;