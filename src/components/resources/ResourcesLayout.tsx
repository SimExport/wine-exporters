import { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import PublicLayout from "./PublicLayout";
import { BrandLoading } from "@/components/BrandLoading";

/** Connecté : mise en page du tableau de bord (inchangée). Visiteur : mise en page publique. */
const ResourcesLayout = ({ children }: { children: ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <BrandLoading />
    );
  }
  return user ? <DashboardLayout>{children}</DashboardLayout> : <PublicLayout>{children}</PublicLayout>;
};

export default ResourcesLayout;
