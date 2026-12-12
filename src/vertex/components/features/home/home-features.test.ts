import { describe, expect, it } from "vitest";
import {
  NO_PERMISSION,
  getAdminFeatures,
  getFeatureGridClass,
  getHomeFeatures,
  getHomeTips,
  type AdminAccess,
  type HomeAccess,
} from "./home-features";

const personal: HomeAccess = {
  isPersonalContext: true,
  organisationName: "",
  canViewDevices: true,
  canViewSites: true,
  canViewMembers: false,
  canViewRoles: false,
  membersHref: "",
  rolesHref: "",
};

const organisation: HomeAccess = {
  isPersonalContext: false,
  organisationName: "KCCA",
  canViewDevices: true,
  canViewSites: true,
  canViewMembers: true,
  canViewRoles: true,
  membersHref: "https://analytics.example/org/kcca/members",
  rolesHref: "https://analytics.example/org/kcca/roles",
};

const admin: AdminAccess = {
  canViewNetworks: true,
  canViewDevices: true,
  canViewSites: true,
  canViewShipping: true,
  networkRequests: true,
  siteManagement: true,
  shipping: true,
};

describe("getHomeFeatures", () => {
  it("sends the personal workspace to its own devices and sites", () => {
    const features = getHomeFeatures(personal);

    expect(features.map((feature) => feature.id)).toEqual(["devices", "add_device", "sites", "cohorts"]);
    expect(features[0]).toMatchObject({ title: "My devices", href: "/devices/my-devices" });
    expect(features[2]).toMatchObject({ title: "My sites", href: "/sites/my-sites" });
    expect(features[1]).toMatchObject({ action: "add_device" });
    expect(features.every((feature) => !feature.lockedReason)).toBe(true);
  });

  it("sends an organisation to its device and site lists, plus members and roles in Nexus", () => {
    const features = getHomeFeatures(organisation);

    expect(features.map((feature) => feature.id)).toEqual([
      "devices",
      "add_device",
      "sites",
      "cohorts",
      "members",
      "roles",
    ]);
    expect(features[0]).toMatchObject({ title: "Devices", href: "/devices/overview" });
    expect(features[0].description).toContain("KCCA");
    expect(features[4].externalHref).toBe(organisation.membersHref);
    expect(features[5].externalHref).toBe(organisation.rolesHref);
  });

  it("keeps cards the role can't use, locked, instead of hiding them", () => {
    const features = getHomeFeatures({ ...organisation, canViewDevices: false, canViewSites: false });
    const lockedIds = features.filter((feature) => feature.lockedReason).map((feature) => feature.id);

    expect(lockedIds).toEqual(["devices", "sites", "cohorts"]);
    expect(features[0].lockedReason).toBe(NO_PERMISSION);
  });

  it("never locks My Devices, which has no permission check of its own", () => {
    const [myDevices] = getHomeFeatures({ ...personal, canViewDevices: false });
    expect(myDevices.lockedReason).toBeUndefined();
  });

  it("leaves out members and roles without the permission or an organisation link", () => {
    const ids = (access: HomeAccess) => getHomeFeatures(access).map((feature) => feature.id);

    expect(ids({ ...organisation, canViewMembers: false, canViewRoles: false })).not.toContain("members");
    expect(ids({ ...organisation, membersHref: "", rolesHref: "" })).not.toContain("roles");
    expect(ids({ ...personal, canViewMembers: true, membersHref: "x" })).not.toContain("members");
  });
});

describe("getAdminFeatures", () => {
  it("matches the Administrative Panel menu", () => {
    expect(getAdminFeatures(admin).map((feature) => feature.href)).toEqual([
      "/admin/networks",
      "/admin/networks/requests",
      "/admin/cohorts",
      "/admin/sites",
      "/admin/grids",
      "/admin/shipping",
    ]);
  });

  it("follows the feature flags", () => {
    const features = getAdminFeatures({ ...admin, networkRequests: false, siteManagement: false, shipping: false });
    expect(features.map((feature) => feature.id)).toEqual(["admin_networks", "admin_cohorts"]);
  });

  it("opens shipping with either the shipping or the network permission", () => {
    const shipping = (access: Partial<AdminAccess>) =>
      getAdminFeatures({ ...admin, ...access }).find((feature) => feature.id === "admin_shipping");

    expect(shipping({ canViewShipping: false })?.lockedReason).toBeUndefined();
    expect(shipping({ canViewShipping: false, canViewNetworks: false })?.lockedReason).toBe(NO_PERMISSION);
  });
});

describe("getHomeTips", () => {
  const base = { isPersonalContext: true, canViewDevices: true, beaconHref: "https://beacon.example", showDesktopApp: true };

  it("gives every tip somewhere to go", () => {
    for (const tip of getHomeTips(base)) {
      expect(Boolean(tip.href || tip.externalHref || tip.section)).toBe(true);
    }
  });

  it("filters the device list of the current workspace", () => {
    const tip = (isPersonalContext: boolean) =>
      getHomeTips({ ...base, isPersonalContext }).find((item) => item.id === "not_transmitting");

    expect(tip(true)?.href).toBe("/devices/my-devices?status=not_transmitting");
    expect(tip(false)?.href).toBe("/devices/overview?status=not_transmitting");
  });

  it("drops the desktop app tip inside the desktop app, and the cohort tip without access", () => {
    const ids = getHomeTips({ ...base, showDesktopApp: false, canViewDevices: false }).map((tip) => tip.id);
    expect(ids).not.toContain("desktop_app");
    expect(ids).not.toContain("cohorts");
  });
});

describe("getFeatureGridClass", () => {
  it("uses four columns only for four cards, so none sits alone on a row", () => {
    expect(getFeatureGridClass(4)).toContain("xl:grid-cols-4");
    expect(getFeatureGridClass(6)).toContain("lg:grid-cols-3");
    expect(getFeatureGridClass(2)).toBe("sm:grid-cols-2");
  });
});
