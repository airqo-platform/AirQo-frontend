"use client";

import React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Plus, Upload, AlertTriangle } from "lucide-react";
import { useAppSelector } from "@/core/redux/hooks";
import { PERMISSIONS } from "@/core/permissions/constants";
import { useUserContext } from "@/core/hooks/useUserContext";
import { usePermission, usePermissions, usePermissionDescription } from "@/core/hooks/usePermissions";
import ReusableDialog from "@/components/shared/dialog/ReusableDialog";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDevices, useMyDevices } from "@/core/hooks/useDevices";
import { useGroupCohorts, usePersonalUserCohorts } from "@/core/hooks/useCohorts";
import { useQueryClient } from "@tanstack/react-query";
import NetworkVisibilityCard from "@/components/features/home/network-visibility-card";
import OnboardingChecklistWrapper from "@/components/onboarding-checklist";
import {
  BeaconCard,
  FeatureGrid,
  HomeHeader,
  RecentPages,
  SectionTitle,
} from "@/components/features/home/home-sections";
import {
  canOpenAdminPage,
  getAdminFeatures,
  getDevicesHref,
  getHomeFeatures,
  getHomeTips,
  getNexusOrgSlug,
  isLockedOnHome,
  type HomeFeature,
} from "@/components/features/home/home-features";
import { cn } from "@/lib/utils";
import { Device } from "@/app/types/devices";
import { useGroupDetails } from "@/core/hooks/useGroups";
import { useOnboarding } from "@/core/hooks/useOnboarding";
import { getCanonicalRoute, useRecentlyVisited } from "@/core/hooks/useRecentlyVisited";
import { isRouteAccessible } from "@/core/hooks/useContextAwareRouting";
import { useDetectedPlatform } from "@/core/hooks/useDetectedPlatform";
import { getBeaconUrl } from "@/core/utils/beaconHealth";
import { ANALYTICS_BASE_URL, getEnvironmentAwareUrl } from "@/core/urls";
import { ROUTE_LINKS } from "@/core/routes";
import { formatTitle } from "@/components/features/org-picker/organization-picker";
import ReusableToast from "@/components/shared/toast/ReusableToast";
import vertexConfig from "@/vertex.config";
import { trackEvent } from "@/lib/track";

const MAX_RECENT_PAGES = 3;
const TOTAL_STEPS = 3;

// ─── Skeletons ────────────────────────────────────────────────────────────────

const StatsSkeleton = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 w-full">
    {[1, 2, 3, 4, 5].map((i) => (
      <div key={i} className="rounded-lg bg-white dark:bg-gray-800 border p-6">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-xl" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
          <Skeleton className="h-10 w-16" />
        </div>
      </div>
    ))}
  </div>
);

const HomeSkeleton = () => (
  <div className="space-y-8" role="status" aria-label="Loading your home page">
    <div className="space-y-2">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-8 w-80 max-w-full" />
      <Skeleton className="h-4 w-96 max-w-full" />
    </div>
    <StatsSkeleton />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-28 rounded-lg" />
      ))}
    </div>
  </div>
);

// ─── Lazy-loaded heavy components ─────────────────────────────────────────────

const DashboardStatsCards = dynamic(
  () => import("@/components/features/dashboard/stats-cards").then((mod) => ({
    default: mod.DashboardStatsCards,
  })),
  { ssr: false, loading: () => <StatsSkeleton /> }
);

const HomeTip = dynamic(() => import("@/components/features/home/home-tip"), {
  ssr: false,
  loading: () => <div className="min-h-28 rounded-xl border border-primary/15 bg-primary/[0.03]" />,
});

// Only fetched when someone asks for the tour
const HomeTour = dynamic(() => import("@/components/features/home/home-tour"), { ssr: false });

const ClaimDeviceModal = dynamic(
  () => import("@/components/features/claim/claim-device-modal"),
  { ssr: false }
);

const ImportDeviceModal = dynamic(
  () => import("@/components/features/devices/import-device-modal"),
  { ssr: false }
);

const AssignCohortDevicesDialog = dynamic(
  () => import("@/components/features/cohorts/assign-cohort-devices").then(mod => ({ default: mod.AssignCohortDevicesDialog })),
  { ssr: false }
);

const LoginFeedbackToast = dynamic(
  () => import("@/components/features/feedback/login-feedback-toast"),
  { ssr: false }
);

// ─── Small pieces ─────────────────────────────────────────────────────────────

/** "Paul" from an account stored as "paul", without upsetting "McDonald" or "élodie". */
const toFirstName = (value?: string) =>
  (value || "there").replace(/(^|\s)\S/g, (start) => start.toUpperCase());

const FOOTER_LINK_CLASSES = "rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

// ─── Page component ───────────────────────────────────────────────────────────

const WelcomePage = () => {
  const { data: session } = useSession();
  const {
    userContext,
    userScope,
    hasError,
    error,
    isLoading: isLoadingUserContext,
    isPersonalContext,
    getContextPermissions,
    getSidebarConfig,
  } = useUserContext();

  const [isClaimModalOpen, setIsClaimModalOpen] = React.useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = React.useState(false);
  const [justCompletedClaim, setJustCompletedClaim] = React.useState(false);
  const [isAddDeviceChoiceOpen, setIsAddDeviceChoiceOpen] = React.useState(false);
  const [isAssignCohortModalOpen, setIsAssignCohortModalOpen] = React.useState(false);
  const [isTourOpen, setIsTourOpen] = React.useState(false);
  const [newlyClaimedDevice, setNewlyClaimedDevice] = React.useState<Pick<Device, "_id" | "name" | "long_name">[] | undefined
  >();
  const [highlightVisibility, setHighlightVisibility] = React.useState(false);
  const visibilityRef = React.useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const isMounted = React.useRef(true);
  const { visitedPages } = useRecentlyVisited();
  const { isElectron } = useDetectedPlatform();

  React.useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const user = useAppSelector((state) => state.user.userDetails);
  const userId = (session?.user as { id?: string })?.id || user?._id;

  // Stable key per workspace — personal users get their own key, org users get their
  // actual group ID so switching Kampala ↔ Wakiso gives independent checklist state.
  const activeGroup = useAppSelector((state) => state.user.activeGroup);
  const orgId = userContext === "personal"
    ? `personal_${userId}`
    : activeGroup?._id
    ? `org_${activeGroup._id}`
    : null;

  const { isLoading: isLoadingGroupDetails } = useGroupDetails(activeGroup?._id as string, {
    enabled: userScope === "organisation" && !!activeGroup?._id,
    staleTime: 5 * 60 * 1000,
  });

  const { activeChecklistState, updateChecklist } = useOnboarding();

  // ── Permissions ────────────────────────────────────────────────────────────
  const permissionsToCheck = [PERMISSIONS.DEVICE.CLAIM];
  const permissionsMap = usePermissions(permissionsToCheck);
  const canClaimDevice = permissionsMap[PERMISSIONS.DEVICE.CLAIM];
  const claimDevicePermissionDescription = usePermissionDescription(PERMISSIONS.DEVICE.CLAIM);
  const canViewMembers = usePermission(PERMISSIONS.MEMBER.VIEW);
  const canViewRoles = usePermission(PERMISSIONS.ROLE.VIEW);
  // Cohort pages check DEVICE.VIEW themselves. contextPermissions.canViewDevices can't stand in
  // for it: in the personal workspace it is always true, because people own their devices.
  const canViewCohorts = usePermission(PERMISSIONS.DEVICE.VIEW);
  const contextPermissions = getContextPermissions();

  // ── Device data ────────────────────────────────────────────────────────────
  const { devices: groupDevices, isLoading: isLoadingGroupDevices } = useDevices({
    limit: 1,
    enabled: userScope === "organisation",
  });

  const { data: myDevicesData, isLoading: isLoadingMyDevices } = useMyDevices(
    userId || "",
    undefined,
    { enabled: !!userId && userScope === "personal" }
  );

  // Cohort data — used to auto-detect step 2 completion
  const { data: groupCohortIds } = useGroupCohorts(activeGroup?._id, {
    enabled: userScope === "organisation" && !!activeGroup?._id,
  });
  const { data: personalCohortIds } = usePersonalUserCohorts(userId, {
    enabled: !!userId && userScope === "personal",
  });

  const hasDevices =
    userScope === "personal"
      ? (myDevicesData?.devices ?? []).length > 0
      : groupDevices.length > 0;

  const hasCohorts =
    userScope === "personal"
      ? (personalCohortIds ?? []).length > 0
      : (groupCohortIds ?? []).length > 0;

  const autoSteps = React.useMemo(() => {
    if (!orgId) return [];

    const steps: string[] = [];
    if (hasDevices) {
      steps.push("add-device", "assign-cohort");
    } else if (hasCohorts) {
      steps.push("assign-cohort");
    }
    return steps;
  }, [orgId, hasDevices, hasCohorts]);

  const visuallyCompletedSteps = React.useMemo(() => {
    return Array.from(new Set([...(activeChecklistState.completedSteps || []), ...autoSteps]));
  }, [activeChecklistState.completedSteps, autoSteps]);

  const allStepsComplete = visuallyCompletedSteps.length >= TOTAL_STEPS;
  const isLoadingGroupDetailsSafe = userScope === "organisation" && isLoadingGroupDetails;
  const showChecklist = !allStepsComplete && !activeChecklistState.dismissed && !isLoadingGroupDetailsSafe && !activeChecklistState.isMissing;

  // ── Where Home can send people ─────────────────────────────────────────────
  const organisationName = formatTitle(activeGroup?.grp_title || "");
  const orgSlug = getNexusOrgSlug(activeGroup);
  // Same rule as the Administrative Panel in the main menu
  const canViewAdminPanel = isPersonalContext && !!contextPermissions.canViewNetworks;
  const beaconHref = getBeaconUrl("/dashboard/home", activeGroup?.grp_title);
  const showDesktopApp = vertexConfig.features.desktopDownload && !isElectron;

  const features = getHomeFeatures({
    isPersonalContext,
    organisationName,
    canViewDevices: !!contextPermissions.canViewDevices,
    canViewCohorts: !!canViewCohorts,
    canViewSites: !!contextPermissions.canViewSites,
    canViewMembers: !!canViewMembers,
    canViewRoles: !!canViewRoles,
    membersHref: orgSlug ? `${ANALYTICS_BASE_URL}/org/${orgSlug}/members` : "",
    rolesHref: orgSlug ? `${ANALYTICS_BASE_URL}/org/${orgSlug}/roles` : "",
  });

  const adminFeatures = canViewAdminPanel
    ? getAdminFeatures({
        canViewNetworks: !!contextPermissions.canViewNetworks,
        canViewCohorts: !!canViewCohorts,
        canViewSites: !!contextPermissions.canViewSites,
        canViewShipping: !!contextPermissions.canViewShipping,
        networkRequests: vertexConfig.features.networkRequests,
        siteManagement: vertexConfig.features.siteManagement,
        shipping: vertexConfig.features.shipping,
      })
    : [];

  const tips = getHomeTips({
    isPersonalContext,
    canViewCohorts: !!canViewCohorts,
    beaconHref,
    showDesktopApp,
  });

  const sidebarConfig = getSidebarConfig();
  const recentPages = visitedPages
    .filter((page) => page.href !== ROUTE_LINKS.HOME)
    // Admin pages each have their own permission on top of the panel's, so ask the page
    .filter((page) =>
      page.href.startsWith("/admin")
        ? canOpenAdminPage(page.href, adminFeatures)
        : isRouteAccessible(page.href, sidebarConfig) && !isLockedOnHome(page.href, features)
    )
    // Labels are stored with the page, so older entries pick up today's names
    .map((page) => ({ ...page, label: getCanonicalRoute(page.href)?.label ?? page.label }))
    .slice(0, MAX_RECENT_PAGES)
    // Cohorts and Sites exist both in the workspace and in the admin panel
    .map((page, _, pages) =>
      page.href.startsWith("/admin") &&
      pages.some((other) => other.label === page.label && !other.href.startsWith("/admin"))
        ? { ...page, label: `${page.label} (admin)` }
        : page
    );

  // ── Actions ────────────────────────────────────────────────────────────────

  const openAddDeviceChoice = React.useCallback(() => {
    trackEvent("home_action_selected", { action: "add_device", source: "checklist" });
    setIsAddDeviceChoiceOpen(true);
  }, []);

  const openAssignCohort = React.useCallback(() => {
    trackEvent("home_action_selected", { action: "assign_cohort", source: "checklist" });
    setIsAssignCohortModalOpen(true);
  }, []);

  const handleGoToVisibility = React.useCallback(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        visibilityRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        setHighlightVisibility(true);
        setTimeout(() => setHighlightVisibility(false), 4000); // longer — matches coach mark
      });
    });
  }, []);

  const goToVisibilityFromChecklist = React.useCallback(() => {
    trackEvent("home_action_selected", { action: "set_visibility", source: "checklist" });
    handleGoToVisibility();
  }, [handleGoToVisibility]);

  const handleFeatureAction = React.useCallback((feature: HomeFeature) => {
    if (feature.action === "add_device") setIsAddDeviceChoiceOpen(true);
  }, []);

  const startTour = React.useCallback(() => {
    trackEvent("home_action_selected", { action: "start_tour" });
    setIsTourOpen(true);
  }, []);

  const closeTour = React.useCallback(() => setIsTourOpen(false), []);

  const openClaimModal = React.useCallback(() => {
    if (justCompletedClaim) return;
    trackEvent("home_action_selected", { action: "claim_device", source: "add_device_choice" });
    setIsAddDeviceChoiceOpen(false);
    setIsClaimModalOpen(true);
  }, [justCompletedClaim]);

  const openImportModal = React.useCallback(() => {
    trackEvent("home_action_selected", { action: "register_device", source: "add_device_choice" });
    setIsAddDeviceChoiceOpen(false);
    setIsImportModalOpen(true);
  }, []);

  const refreshHomeData = React.useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["devices"] });
    queryClient.invalidateQueries({ queryKey: ["myDevices"] });
    queryClient.invalidateQueries({ queryKey: ["groupCohorts"] });
    queryClient.invalidateQueries({ queryKey: ["personalUserCohorts"] });
    queryClient.invalidateQueries({ queryKey: ["cohorts"] });
    queryClient.invalidateQueries({ queryKey: ["deviceCount"] });
  }, [queryClient]);

  const handleDeviceAdded = React.useCallback(
    (deviceInfo?: { deviceId?: string; deviceName?: string; cohortId?: string; isCohortImport?: boolean }) => {
      setJustCompletedClaim(true);
      setTimeout(() => setJustCompletedClaim(false), 1000);
      refreshHomeData();

      if (deviceInfo?.isCohortImport || deviceInfo?.cohortId) {
        setNewlyClaimedDevice(undefined);
        updateChecklist({
          action: 'mark_step_complete',
          step_id: 'add-device',
        });
      } else {
        if (deviceInfo?.deviceId) {
          setNewlyClaimedDevice([{ _id: deviceInfo.deviceId, name: deviceInfo.deviceName || "", long_name: deviceInfo.deviceName || "" }]);
        }
        updateChecklist({
          action: 'mark_step_complete',
          step_id: 'add-device',
        });
      }
    },
    [refreshHomeData, updateChecklist]
  );

  const handleCohortAssigned = React.useCallback(() => {
    updateChecklist({
      action: 'mark_step_complete',
      step_id: 'assign-cohort',
    });
    setNewlyClaimedDevice(undefined);
  }, [updateChecklist]);

  // ── Early returns ──────────────────────────────────────────────────────────

  if (hasError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen">
        <AlertTriangle className="w-8 h-8 text-red-500 mb-2" />
        <span className="text-lg text-red-600 font-semibold">
          {error || "Failed to load dashboard context."}
        </span>
      </div>
    );
  }

  const renderSharedModals = () => (
    <>
      <AssignCohortDevicesDialog
        open={isAssignCohortModalOpen && showChecklist}
        onOpenChange={(open) => {
          setIsAssignCohortModalOpen(open);
          if (!open) setNewlyClaimedDevice(undefined);
        }}
        selectedDevices={newlyClaimedDevice as Device[]}
        onSuccess={handleCohortAssigned}
        title="Group your devices"
      />

      <ClaimDeviceModal
        isOpen={isClaimModalOpen}
        onClose={() => setIsClaimModalOpen(false)}
        onSuccess={handleDeviceAdded}
        mode={showChecklist ? "guided" : "fast"}
      />
      <ImportDeviceModal
        open={isImportModalOpen}
        onOpenChange={open => setIsImportModalOpen(open)}
        onSuccess={handleDeviceAdded}
        mode={showChecklist ? "guided" : "fast"}
      />
      <ReusableDialog
        isOpen={isAddDeviceChoiceOpen}
        onClose={() => setIsAddDeviceChoiceOpen(false)}
        title="Add a device"
        showFooter={false}
        size="xl"
      >
        <div className="flex flex-col gap-4 py-4">
          <button
            onClick={openClaimModal}
            className="flex items-center gap-4 p-4 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-medium text-gray-900 dark:text-white">
                Claim AirQo Device
              </span>
              <span className="block text-sm text-gray-500 dark:text-gray-400">
                Received an AirQo sensor? Claim it into your workspace
              </span>
            </div>
          </button>

          <button
            onClick={openImportModal}
            className="flex items-center gap-4 p-4 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-medium text-gray-900 dark:text-white">
                Register Non-AirQo Device
              </span>
              <span className="block text-sm text-gray-500 dark:text-gray-400">
                Register a sensor from a different manufacturer, singly or from
                a CSV template.
              </span>
            </div>
          </button>
        </div>
      </ReusableDialog>

      {isTourOpen && <HomeTour onClose={closeTour} />}
    </>
  );

  const isLoading =
    (userScope === "personal" && isLoadingMyDevices) ||
    (userScope === "organisation" && isLoadingGroupDevices) ||
    isLoadingUserContext;

  if (isLoading) {
    return (
      <>
        <HomeSkeleton />
        {renderSharedModals()}
      </>
    );
  }

  // ── Shared sections ────────────────────────────────────────────────────────

  const firstName = toFirstName(
    (session?.user as { firstName?: string } | undefined)?.firstName ||
      user?.firstName ||
      user?.userName?.split("@")[0]
  );

  const workspace = isPersonalContext ? (
    <>
      You&apos;re in <span className="font-semibold text-foreground">your personal workspace</span>. Devices here
      are the ones you own.
    </>
  ) : (
    <>
      You&apos;re in the <span className="font-semibold text-foreground">{organisationName || "organisation"}</span>{" "}
      workspace. Devices here belong to the organisation.
    </>
  );

  const checklist = showChecklist ? (
    // -mb-6 cancels the checklist's own bottom margin, so it spaces like every other section
    <div data-tour="home-setup" className="-mb-6">
      <OnboardingChecklistWrapper
        autoCompletedSteps={autoSteps}
        onAddDevice={openAddDeviceChoice}
        onGoToCohorts={openAssignCohort}
        onGoToVisibility={goToVisibilityFromChecklist}
        canClaimDevice={canClaimDevice}
        isLoadingGroupDetailsSafe={isLoadingGroupDetailsSafe}
        missingPermission={PERMISSIONS.DEVICE.CLAIM}
        missingPermissionDescription={claimDevicePermissionDescription}
      />
    </div>
  ) : null;

  const adminSection = adminFeatures.length > 0 && (
    <section aria-labelledby="home-admin-title" className="space-y-3" data-tour="home-admin">
      <SectionTitle id="home-admin-title">Administration</SectionTitle>
      <FeatureGrid features={adminFeatures} source="admin" onAction={handleFeatureAction} />
    </section>
  );

  const footer = (
    <nav aria-label="More options" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium">
      {showDesktopApp && (
        <Link
          href={ROUTE_LINKS.DOWNLOAD}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent("app_link_opened", { destination: "desktop_download", source: "home_footer" })}
          className={FOOTER_LINK_CLASSES}
        >
          Get the desktop app
        </Link>
      )}
      <a
        href={getEnvironmentAwareUrl("https://analytics.airqo.net/")}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("app_link_opened", { destination: "nexus", source: "home_footer" })}
        className={FOOTER_LINK_CLASSES}
      >
        View air quality in Nexus
      </a>
      <a
        href={`${ANALYTICS_BASE_URL}/request-organization`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("app_link_opened", { destination: "nexus", source: "home_request_organization" })}
        className={FOOTER_LINK_CLASSES}
      >
        Request a new organisation
      </a>
    </nav>
  );

  // ── No devices or cohorts yet: what to do first, then what Vertex can do ────

  if (!hasDevices && !hasCohorts) {
    return (
      <>
        <div className="space-y-8 pb-6">
          <HomeHeader
            greeting={`Welcome, ${firstName}`}
            title="Set up your workspace"
            workspace={workspace}
            onStartTour={startTour}
          />

          {checklist ?? (
            <section aria-labelledby="home-first-device-title" className="space-y-3" data-tour="home-setup">
              <SectionTitle id="home-first-device-title">Add your first device</SectionTitle>
              <div className="grid gap-4 md:grid-cols-2">
                <Card className="flex flex-col gap-3 p-6">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Plus className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold text-foreground">Claim an AirQo device</h3>
                  <p className="flex-1 text-sm text-muted-foreground">
                    Received an AirQo sensor? Claim it with its device name or the QR code on its label.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      trackEvent("home_action_selected", { action: "claim_device", source: "empty_state" });
                      setIsClaimModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 self-start rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    Claim AirQo Device
                  </button>
                </Card>
                <Card className="flex flex-col gap-3 p-6">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold text-foreground">Register a non-AirQo device</h3>
                  <p className="flex-1 text-sm text-muted-foreground">
                    Using a sensor from another manufacturer? Register it on its own, or many at once from a CSV.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      trackEvent("home_action_selected", { action: "register_device", source: "empty_state" });
                      setIsImportModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 self-start rounded-md border border-primary/30 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    Register Non-AirQo Device
                  </button>
                </Card>
              </div>
            </section>
          )}

          <section aria-labelledby="home-jump-title" className="space-y-3" data-tour="home-jump">
            <SectionTitle id="home-jump-title">What you can do in Vertex</SectionTitle>
            {/* Adding a device already has its own section above */}
            <FeatureGrid
              features={features.filter((feature) => feature.action !== "add_device")}
              source="setup"
              onAction={handleFeatureAction}
            />
          </section>

          {adminSection}
          {footer}
        </div>
        {renderSharedModals()}
      </>
    );
  }

  // ── Devices or cohorts already: how things are, and where to go next ──────

  return (
    <>
      <div className="space-y-8 pb-6">
        <HomeHeader
          greeting={`Welcome back, ${firstName}`}
          title="What would you like to do?"
          workspace={workspace}
          onStartTour={startTour}
        />

        {checklist}

        <section aria-labelledby="home-status-title" className="space-y-3" data-tour="home-status">
          <SectionTitle
            id="home-status-title"
            aside={
              <Link
                href={getDevicesHref(isPersonalContext)}
                onClick={() => trackEvent("home_action_selected", { action: "view_all_devices" })}
                className="text-sm font-medium text-primary hover:underline"
              >
                View all devices
              </Link>
            }
          >
            Your devices right now
          </SectionTitle>
          <DashboardStatsCards />
        </section>

        <section aria-label="Device health and tips" className="grid gap-3 md:grid-cols-2">
          <BeaconCard href={beaconHref} />
          <HomeTip
            tips={tips}
            onSection={(section) => {
              if (section === "visibility") handleGoToVisibility();
            }}
          />
        </section>

        {recentPages.length > 0 && (
          <section aria-labelledby="home-recent-title" className="space-y-3" data-tour="home-recent">
            <SectionTitle id="home-recent-title">Continue where you left off</SectionTitle>
            <RecentPages pages={recentPages} />
          </section>
        )}

        <section aria-labelledby="home-jump-title" className="space-y-3" data-tour="home-jump">
          <SectionTitle id="home-jump-title">Jump right in</SectionTitle>
          <FeatureGrid features={features} source="returning" onAction={handleFeatureAction} />
        </section>

        {adminSection}

        <section
          ref={visibilityRef}
          aria-labelledby="home-visibility-title"
          className={cn(
            "scroll-mt-24 space-y-3 rounded-lg transition-shadow",
            highlightVisibility && "ring-2 ring-blue-300 ring-offset-4 dark:ring-blue-600 dark:ring-offset-gray-900"
          )}
        >
          <SectionTitle id="home-visibility-title">Who can see your devices&apos; data</SectionTitle>
          <Card className="px-6 py-4">
            <NetworkVisibilityCard
              showCoachMark={highlightVisibility}
              onVisibilityChanged={() => {
                const nextCompletedSteps = Array.from(
                  new Set([...visuallyCompletedSteps, "set-visibility"])
                );
                const justCompletedSetup =
                  !visuallyCompletedSteps.includes("set-visibility") &&
                  nextCompletedSteps.length >= TOTAL_STEPS;

                updateChecklist({
                  action: 'mark_step_complete',
                  step_id: 'set-visibility',
                });

                if (justCompletedSetup) {
                  ReusableToast({
                    message: "Workspace setup complete. You're ready to monitor and manage your devices.",
                    type: "SUCCESS",
                  });
                  setTimeout(() => {
                    if (isMounted.current) {
                      updateChecklist({ action: 'dismiss_checklist' });
                    }
                  }, 2000);
                }
              }}
            />
          </Card>
        </section>

        {footer}

        {userId && (user?.email || user?.userName) && (
          <LoginFeedbackToast
            userId={userId}
            email={(user?.email || user?.userName) as string}
          />
        )}
      </div>
      {renderSharedModals()}
    </>
  );
};

export default WelcomePage;
