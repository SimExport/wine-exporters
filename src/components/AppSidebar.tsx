import { monetizationEnabled } from '@/lib/monetization';
import { LayoutDashboard, Mail, User, Database, Target, Settings, CreditCard, LogOut, Shield, Kanban, Zap, Rocket, Bell, BellRing, Megaphone, Users, CheckCheck, Trash2, HelpCircle, UserPlus, FileSearch, UsersRound, Sparkles, BookOpen, HeartPulse } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useRole } from '@/hooks/useRole';
import { useSubscription } from '@/hooks/useSubscription';
import { useToast } from '@/hooks/use-toast';
import { useNotifications } from '@/hooks/useNotifications';
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarFooter } from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { formatRelative } from '@/lib/format';
import { BrandLogo } from '@/components/BrandLogo';
import { useOpenBlockingIncidents } from '@/hooks/useOpenBlockingIncidents';

const navigationItems = [
  { key: "dashboard", url: "/dashboard", icon: LayoutDashboard },
  { key: "profile", url: "/profile", icon: User },
  { key: "importers", url: "/importers", icon: Database },
  { key: "campaigns", url: "/campaigns", icon: Mail },
  { key: "sourcing", url: "/recherches", icon: FileSearch },
  { key: "opportunities", url: "/opportunites", icon: Sparkles },
  { key: "crm", url: "/pipeline", icon: Kanban },
  { key: "roadmap", url: "/roadmap", icon: Rocket },
  { key: "resources", url: "/ressources", icon: BookOpen },
  { key: "help", url: "/help", icon: HelpCircle },
] as const;

const settingsItems = [
  { key: "settings", url: "/settings", icon: Settings },
  { key: "billing", url: "/billing", icon: CreditCard },
] as const;

export function AppSidebar() {
  const { t } = useTranslation();
  const {
    user,
    signOut
  } = useAuth();
  const {
    isAdmin
  } = useRole();
  const openBlocking = useOpenBlockingIncidents(isAdmin);
  const {
    hasPaidAccess,
    campaignsRemaining,
    loading: subscriptionLoading
  } = useSubscription();
  const {
    toast
  } = useToast();
  const { notifications, unreadCount, markAllRead, clearAll, addNotification } = useNotifications();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname;
  // Read-only balance display. No credit reset or consumption from the sidebar.
  const creditBalance = useQuery({
    queryKey: ['sidebar-credit-balance', user?.id],
    enabled: !!user?.id && hasPaidAccess && !subscriptionLoading,
    queryFn: async () => {
      const { data, error } = await (monetizationEnabled ? (supabase.rpc as any)('credit_wallet') : supabase.from('user_credits').select('campaign_credits, search_credits, export_credits').eq('user_id', user!.id).maybeSingle());
      if (error) throw error;
      return data;
    },
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });
  const isActive = (path: string) => currentPath === path;
  const getNavCls = ({
    isActive
  }: {
    isActive: boolean;
  }) => isActive ? "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90 hover:text-sidebar-primary-foreground font-bold rounded-xl" : "rounded-xl text-white hover:bg-sidebar-accent hover:text-white";
  const handleSignOut = async () => {
    try {
      await signOut();
      toast({
        title: t('sidebar.signOutSuccess'),
        description: t('sidebar.signOutDescription')
      });
    } catch (error) {
      toast({
        title: t('common.error'),
        description: t('sidebar.signOutError'),
        variant: "destructive"
      });
    }
  };
  return <Sidebar collapsible="icon" className="hidden md:flex">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex h-16 items-center px-1 group-data-[collapsible=icon]:justify-center">
          <BrandLogo variant="markCream" className="hidden h-10 w-10 group-data-[collapsible=icon]:block" />
          <BrandLogo variant="whiteTransparent" className="h-14 w-auto max-w-[230px] group-data-[collapsible=icon]:hidden" />
        </div>
      </SidebarHeader>

      <SidebarContent>
        {[
          { label: 'nav.navigation', keys: ['dashboard', 'profile'] },
          { label: 'nav.prospecting', keys: ['importers', 'campaigns', 'sourcing', 'opportunities'] },
          { label: 'nav.followUp', keys: ['crm'] },
          { label: 'nav.support', keys: ['roadmap', 'resources', 'help'] },
        ].map(group => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{t(group.label)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {navigationItems.filter(item => group.keys.includes(item.key)).map(item => (
                  <SidebarMenuItem key={item.key}>
                    <SidebarMenuButton asChild className="min-h-9">
                      <NavLink to={item.url} end={item.key === 'dashboard'} className={({ isActive }) => getNavCls({ isActive: isActive || (item.key === 'crm' && currentPath.startsWith('/prospects/')) })} data-crm-active={item.key === 'crm' && currentPath.startsWith('/prospects/') ? 'true' : undefined}>
                        <item.icon className="h-4 w-4" />
                        <span>{t(`nav.${item.key}`)}</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {isAdmin && <SidebarGroup>
            <SidebarGroupLabel>{t('nav.administration')}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink to="/admin/campaigns" end className={getNavCls}>
                      <Shield className="h-4 w-4" />
                      <span>{t('nav.adminCampaigns')}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink to="/admin/recherches" end className={getNavCls}>
                      <FileSearch className="h-4 w-4" />
                      <span>{t('nav.adminSourcing')}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink to="/admin/invitations" end className={getNavCls}>
                      <UserPlus className="h-4 w-4" />
                      <span>{t('nav.adminInvitations')}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink to="/admin/users" end className={getNavCls}>
                      <UsersRound className="h-4 w-4" />
                      <span>{t('nav.adminUsers')}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink to="/admin/opportunites" end className={getNavCls}>
                      <Sparkles className="h-4 w-4" />
                      <span>{t('nav.adminOpportunities')}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink to="/admin/market-analyses" end className={getNavCls}>
                      <FileSearch className="h-4 w-4" />
                      <span>{t('nav.adminMarketAnalyses')}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink to="/admin/system-health" end className={getNavCls}>
                      <HeartPulse className="h-4 w-4" />
                      <span>{t('nav.adminSystemHealth')}</span>
                      {openBlocking > 0 && <Badge variant="destructive" className="ml-auto h-5 px-1.5 text-[10px]">{openBlocking}</Badge>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink to="/admin/ressources" end className={getNavCls}>
                      <BookOpen className="h-4 w-4" />
                      <span>{t('nav.adminSeoArticles')}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>}

        <SidebarGroup>
          <SidebarGroupLabel>{t('nav.configuration')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {settingsItems.map(item => <SidebarMenuItem key={item.key}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} end className={getNavCls}>
                      <item.icon className="h-4 w-4" />
                      <span>{t(`nav.${item.key}`)}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>)}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        {hasPaidAccess && !subscriptionLoading && (
          <NavLink to="/billing" className="mx-2 rounded-[14px] bg-[#6E252C] p-3 text-white group-data-[collapsible=icon]:hidden">
            <p className="mb-2 font-display text-[15px] font-bold text-white">{t('nav.creditBalance')}</p>
            {[
              { label: 'nav.campaigns', value: creditBalance.data?.campaign_credits },
              { label: 'nav.searchCredits', value: creditBalance.data?.search_credits },
              { label: 'nav.exportCredits', value: creditBalance.data?.export_credits },
            ].map(item => (
              <div key={item.label} className="flex items-center justify-between gap-2 py-1 text-[12px]">
                <span>{t(item.label)}</span>
                <span className="rounded-full bg-[#C8F031] px-2 py-0.5 text-[12px] font-bold tabular-nums text-[#2A0D10]">{item.value ?? '—'}</span>
              </div>
            ))}
          </NavLink>
        )}
        {/* Language switcher */}
        <div className="px-3 pt-2 group-data-[collapsible=icon]:hidden">
          <LanguageSwitcher variant="sidebar" />
        </div>

        {/* Notifications bell */}
        <div className="px-3 py-2">
          {(() => {
            const trigger = (
              <button className="relative flex w-full items-center gap-2 rounded-lg px-3 py-2 hover:bg-sidebar-accent/50 transition-colors text-sidebar-foreground">
                <Bell className="h-4 w-4 shrink-0" />
                <span className="text-[14px] font-semibold group-data-[collapsible=icon]:hidden">{t('sidebar.notifications')}</span>
                {unreadCount > 0 && (
                  <span className="absolute left-0 top-0 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            );

            const panel = (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#6E252C] bg-[#59191F] px-5 py-5 text-white shrink-0">
                  <div className="flex items-center gap-2"><Bell className="h-5 w-5" /><span className="font-display text-[22px] font-bold">{t('sidebar.notifications')}</span>{unreadCount > 0 && <span className="rounded-full bg-[#C8F031] px-2.5 py-1 text-[13px] font-bold text-[#2A0D10]">{unreadCount}</span>}</div>
                  <div className="flex gap-1">
                    {unreadCount > 0 && (
                      <button onClick={markAllRead} className="flex items-center gap-1.5 rounded-[10px] px-2.5 py-2 text-[12px] font-semibold text-white hover:bg-[#6E252C] transition-colors">
                        <CheckCheck className="h-4 w-4" />
                        {t('sidebar.markAllRead')}
                      </button>
                    )}
                    {notifications.length > 0 && (
                      <button onClick={clearAll} aria-label={t('sidebar.clearNotifications')} title={t('sidebar.clearNotifications')} className="flex items-center gap-1.5 rounded-[10px] px-2.5 py-2 text-[12px] font-semibold text-white hover:bg-[#6E252C] transition-colors">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain bg-[#F6EFE4] p-3">
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <Bell className="h-8 w-8 text-muted-foreground/40 mb-2" />
                      <p className="text-sm text-muted-foreground">{t('sidebar.noNotifications')}</p>
                    </div>
                  ) : (
                    notifications.map(notif => {
                      const Icon = notif.type === 'reminder_due' ? BellRing : notif.type === 'new_lead' ? Users : Megaphone;
                      return (
                        <button
                          key={notif.id}
                          onClick={() => { markAllRead(); navigate(notif.link); }}
                          className={`flex w-full items-start gap-3 rounded-[16px] border bg-white p-4 text-left transition-colors hover:border-primary/40 ${!notif.read ? 'border-[#E8DACA] border-l-4 border-l-[#59191F]' : 'border-border'}`}
                        >
                          <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] ${notif.type === 'reminder_due' ? 'bg-[#FBE3D4] text-[#9A2A08]' : notif.type === 'new_lead' ? 'bg-[#EEF9C8] text-[#3E5406]' : 'bg-[#DDEBFF] text-[#1B4A8A]'}`}>
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-[17px] font-bold text-primary leading-tight">{notif.title.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '')}</p>
                            <p className="mt-1.5 break-words text-[14px] text-foreground leading-relaxed">{notif.description}</p>
                            <p className="mt-2 text-[12px] font-medium text-muted-foreground">
                              {formatRelative(notif.created_at)}
                            </p>
                          </div>
                          {!notif.read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );

            if (isMobile) {
              return (
                <Drawer>
                  <DrawerTrigger asChild>{trigger}</DrawerTrigger>
                  <DrawerContent className="max-h-[85vh] overflow-hidden">
                    <div className="flex max-h-[calc(85vh-1.5rem)] flex-col overflow-hidden">{panel}</div>
                  </DrawerContent>
                </Drawer>
              );
            }

            return (
              <Popover>
                <PopoverTrigger asChild>{trigger}</PopoverTrigger>
                <PopoverContent
                  side="right"
                  align="end"
                  sideOffset={8}
                  collisionPadding={12}
                  className="w-[min(480px,calc(100vw-24px))] p-0 max-h-[min(80dvh,640px)] rounded-[24px] overflow-hidden flex flex-col shadow-[0_12px_40px_rgba(89,25,31,.18)]"
                >
                  {panel}
                </PopoverContent>
              </Popover>
            );
          })()}
        </div>

        {!hasPaidAccess && !subscriptionLoading && <div className="px-3 py-2">
            <NavLink to="/billing">
              <div className="flex items-center gap-2 rounded-lg bg-sidebar-accent px-3 py-2 hover:bg-sidebar-accent/80 transition-colors cursor-pointer">
                <Zap className="h-4 w-4 text-white" />
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-sidebar-foreground">
                    {t('sidebar.upgradeToPremium')}
                  </span>
                  <span className="text-[10px] text-white/80">
                    {t('sidebar.upgradeIncluded')}
                  </span>
                </div>
              </div>
            </NavLink>
          </div>}
        
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-2 px-2 py-2">
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-xs text-sidebar-foreground truncate">
                  {user?.email}
                </span>
              </div>
              <SidebarMenuButton onClick={handleSignOut} className="h-8 w-8 hover:bg-sidebar-accent">
                <LogOut className="h-4 w-4" />
              </SidebarMenuButton>
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>;
}