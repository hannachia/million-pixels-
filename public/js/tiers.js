// What a shop for sale comes with, by its size (its pixels inside its walls): a stall, a
// shop or a grand shop. Shared by the server (what an order may hold) and the browser (how
// a shop is shown). A featured shop (an upgrade any shop can buy) is *seen* like a grand
// one: on the map, in the search, the walks and the photo tour; its gallery, card, stats
// and naming rights stay those of its size.
export const TIERS = {
  stall: { t: 'Stall', from: 0, gallery: 2, hold: 10000, extras: false, days: 7, rank: 1 },
  shop: { t: 'Shop', from: 30, gallery: 4, hold: 14000, extras: true, days: 90, rank: 2 },
  grand: { t: 'Grand shop', from: 200, gallery: 12, hold: 20000, extras: true, days: 90, rank: 3, slideshow: true, names: true },
};
export const GALLERY_MAX = TIERS.grand.gallery;

/** The tier of a shop of `pixels` pixels inside its walls. */
export const tierOf = (pixels) => (pixels >= TIERS.grand.from ? 'grand' : pixels >= TIERS.shop.from ? 'shop' : 'stall');
/** How far it is seen: its tier, or a grand shop's if it is featured. */
export const reachOf = (pixels, featured) => (featured ? 'grand' : tierOf(pixels));

// Where visitors came to a shop from (its owner sees them, for a shop or a grand shop).
export const SOURCES = { map: 'The map', search: 'Search', tour: 'Photo tour', wall: 'Zoomed in on the wall', link: 'Its own link', qr: 'Its QR code', other: 'Other' };
