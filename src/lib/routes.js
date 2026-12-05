// Staff dashboards (/admin, /fdm, /seller) keep the original dashboard look
// and chrome; everything else is the customer storefront.
export const isStaffPath = (pathname) => /^\/(admin|fdm|seller)(\/|$)/.test(pathname || '');
