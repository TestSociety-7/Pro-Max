/**
 * Public address of the store. Override with SITE_URL if the domain changes. The address without
 * "www" only forwards to this one, and Google wants the final address.
 */
export const SITE_URL = (process.env.SITE_URL || "https://www.pro-max.store").replace(/\/+$/, "").replace("//pro-max.store", "//www.pro-max.store");
