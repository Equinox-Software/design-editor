// MUI's icon names on top of Iconify. MUI icons are Google's Material Icons,
// which Iconify hosts as the set "ic" with one name per style
// ("baseline-play-arrow"). Pure name tables, no icon data.

import type { IconRef } from "../design/model.ts";

/** Iconify's prefix for Google's Material Icons. */
export const MUI_SET = "ic";

export const MUI_VARIANTS = ["filled", "outlined", "rounded", "sharp", "twoTone"] as const;
export type MuiVariant = (typeof MUI_VARIANTS)[number];

export const MUI_VARIANT_LABELS: Record<MuiVariant, string> = {
  filled: "Filled",
  outlined: "Outlined",
  rounded: "Rounded",
  sharp: "Sharp",
  twoTone: "Two-tone",
};

const STYLE_PREFIX: Record<MuiVariant, string> = {
  filled: "baseline-",
  outlined: "outline-",
  rounded: "round-",
  sharp: "sharp-",
  twoTone: "twotone-",
};

const SYMBOL_SUFFIX: Record<MuiVariant, string> = { filled: "", outlined: "-outline", rounded: "-rounded", sharp: "-sharp", twoTone: "" };

/** MUI names whose Iconify name does not follow from splitting the words. */
const IRREGULAR: Record<string, string> = {
  Co2: "co2",
  Crop169: "crop-16-9",
  Crop32: "crop-3-2",
  Crop54: "crop-5-4",
  Crop75: "crop-7-5",
  EightK: "8k",
  EightKPlus: "8k-plus",
  EightMp: "8mp",
  EighteenMp: "18mp",
  EighteenUpRating: "18-up-rating",
  ElevenMp: "11mp",
  FifteenMp: "15mp",
  FiveG: "5g",
  FiveK: "5k",
  FiveKPlus: "5k-plus",
  FiveMp: "5mp",
  FourGMobiledata: "4g-mobiledata",
  FourGPlusMobiledata: "4g-plus-mobiledata",
  FourK: "4k",
  FourKPlus: "4k-plus",
  FourMp: "4mp",
  FourteenMp: "14mp",
  Grid3x3: "grid-3x3",
  Grid4x4: "grid-4x4",
  NineK: "9k",
  NineKPlus: "9k-plus",
  NineMp: "9mp",
  NineteenMp: "19mp",
  OneK: "1k",
  OneKPlus: "1k-plus",
  SevenK: "7k",
  SevenKPlus: "7k-plus",
  SevenMp: "7mp",
  SeventeenMp: "17mp",
  SixK: "6k",
  SixKPlus: "6k-plus",
  SixMp: "6mp",
  SixteenMp: "16mp",
  SixtyFps: "60fps",
  SixtyFpsSelect: "60fps-select",
  StarBorderPurple500: "star-border-purple500",
  StarPurple500: "star-purple500",
  TenMp: "10mp",
  ThirteenMp: "13mp",
  ThirtyFps: "30fps",
  ThirtyFpsSelect: "30fps-select",
  ThreeDRotation: "3d-rotation",
  ThreeGMobiledata: "3g-mobiledata",
  ThreeK: "3k",
  ThreeKPlus: "3k-plus",
  ThreeMp: "3mp",
  ThreeP: "3p",
  TwelveMp: "12mp",
  TwentyFourMp: "24mp",
  TwentyOneMp: "21mp",
  TwentyThreeMp: "23mp",
  TwentyTwoMp: "22mp",
  TwentyZeroMp: "20mp",
  TwoK: "2k",
  TwoKPlus: "2k-plus",
  TwoMp: "2mp",
  WhatsApp: "whatsapp",
};

/** MUI icons that "ic" lacks under their own name, with the closest icon Iconify has. */
const SUBSTITUTES: Record<string, string> = {
  AddCall: "material-symbols:add-call",
  AssignmentAdd: "material-symbols:assignment-add",
  AssistantNavigation: "material-symbols:assistant-navigation",
  BarcodeReader: "material-symbols:barcode-reader",
  BlockFlipped: "ic:baseline-block",
  CloudySnowing: "material-symbols:cloudy-snowing",
  ConveyorBelt: "material-symbols:conveyor-belt",
  DewPoint: "material-symbols:dew-point",
  EditDocument: "material-symbols:edit-document",
  EditSquare: "material-symbols:edit-square",
  EightteenMp: "ic:baseline-18mp",
  FaceUnlock: "ic:baseline-face",
  FileUploadOff: "material-symbols:file-upload-off",
  FilterListAlt: "ic:baseline-filter-alt",
  FivteenMp: "ic:baseline-15mp",
  Foggy: "material-symbols:foggy",
  Forklift: "material-symbols:forklift",
  FormatListBulletedAdd: "material-symbols:format-list-bulleted-add",
  FrontLoader: "material-symbols:front-loader",
  GitHub: "mdi:github",
  Google: "mdi:google",
  HomeFilled: "ic:baseline-home",
  InfoOutline: "ic:outline-info",
  Instagram: "mdi:instagram",
  LabelImportantOutline: "ic:outline-label-important",
  LightbulbOutline: "ic:outline-lightbulb",
  LinkedIn: "mdi:linkedin",
  LocationPin: "ic:baseline-location-on",
  LockOutline: "ic:outline-lock",
  Microsoft: "mdi:microsoft",
  MovieEdit: "material-symbols:movie-edit",
  NoMealsOuline: "ic:outline-no-meals",
  OneKk: "ic:baseline-10k",
  OutgoingMail: "material-symbols:outgoing-mail",
  Pallet: "material-symbols:pallet",
  Pinterest: "mdi:pinterest",
  RebaseEdit: "material-symbols:rebase-edit",
  Shelves: "material-symbols:shelves",
  SignalWifiConnectedNoInternet0: "ic:baseline-signal-wifi-connected-no-internet-4",
  SignalWifiConnectedNoInternet1: "ic:baseline-signal-wifi-connected-no-internet-4",
  SignalWifiConnectedNoInternet2: "ic:baseline-signal-wifi-connected-no-internet-4",
  SignalWifiConnectedNoInternet3: "ic:baseline-signal-wifi-connected-no-internet-4",
  SignalWifiStatusbar1Bar: "ic:baseline-signal-wifi-1-bar",
  SignalWifiStatusbar2Bar: "ic:baseline-signal-wifi-2-bar",
  SignalWifiStatusbar3Bar: "ic:baseline-signal-wifi-3-bar",
  SignalWifiStatusbarConnectedNoInternet: "ic:baseline-signal-wifi-statusbar-connected-no-internet-4",
  SignalWifiStatusbarConnectedNoInternet1: "ic:baseline-signal-wifi-statusbar-connected-no-internet-4",
  SignalWifiStatusbarConnectedNoInternet2: "ic:baseline-signal-wifi-statusbar-connected-no-internet-4",
  SignalWifiStatusbarConnectedNoInternet3: "ic:baseline-signal-wifi-statusbar-connected-no-internet-4",
  SignalWifiStatusbarNotConnected: "material-symbols:signal-wifi-statusbar-not-connected",
  Snowing: "material-symbols:snowing",
  Sunny: "material-symbols:sunny",
  SunnySnowing: "material-symbols:sunny-snowing",
  ThreeSixty: "ic:baseline-360",
  TimesOneMobiledata: "ic:baseline-1x-mobiledata",
  Trolley: "material-symbols:trolley",
  Twitter: "mdi:twitter",
  VolumeDownAlt: "material-symbols:volume-down-alt",
  WbTwighlight: "ic:baseline-wb-twilight",
  WifiCalling1: "ic:baseline-wifi-calling-3",
  WifiCalling2: "ic:baseline-wifi-calling-3",
  WorkspacesFilled: "ic:baseline-workspaces",
  X: "simple-icons:x",
  YouTube: "mdi:youtube",
};

/** Icons of "ic" that @mui/icons-material does not export. */
const NOT_IN_MUI = new Set([
  "10k",
  "123",
  "1x-mobiledata",
  "360",
  "6-ft-apart",
  "add-chart",
  "adobe",
  "amp-stories",
  "barcode",
  "discord",
  "divide",
  "eco",
  "equals",
  "exposure-neg-1",
  "exposure-neg-2",
  "exposure-plus-1",
  "exposure-plus-2",
  "exposure-zero",
  "flourescent",
  "greater-than",
  "greater-than-equal",
  "horizontal-distribute",
  "leave-bags-at-home",
  "less-than",
  "less-than-equal",
  "log-in",
  "log-out",
  "minus",
  "motion-photos-on",
  "motion-photos-pause",
  "motion-photos-paused",
  "motorcycle",
  "not-equal",
  "outbond",
  "paypal",
  "percentage",
  "pin-off",
  "plus",
  "plus-minus",
  "plus-minus-alt",
  "polymer",
  "qrcode",
  "quora",
  "save-all",
  "sentiment-slightly-dissatisfied",
  "share-arrival-time",
  "shopify",
  "snapchat",
  "tiktok",
  "vertical-distribute",
  "wechat",
  "woo-commerce",
  "wordpress",
]);

const IRREGULAR_BY_ICON = new Map(Object.entries(IRREGULAR).map(([name, icon]) => [icon, name]));

export function isMuiVariant(value: unknown): value is MuiVariant {
  return typeof value === "string" && (MUI_VARIANTS as readonly string[]).includes(value);
}

function kebab(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-zA-Z])(\d)/g, "$1-$2")
    .replace(/(\d)([A-Z])/g, "$1-$2")
    .toLowerCase();
}

function pascal(icon: string): string {
  return icon.replace(/(?:^|-)(.)/g, (_, first: string) => first.toUpperCase());
}

/** The Iconify icon behind a MUI name such as `PlayArrow`. */
export function muiIcon(name: string, variant: MuiVariant = "filled"): IconRef {
  const substitute = Object.hasOwn(SUBSTITUTES, name) ? SUBSTITUTES[name] : undefined;
  if (substitute) {
    const [set, icon] = substitute.split(":");
    return { set, name: set === "material-symbols" ? icon + SYMBOL_SUFFIX[variant] : icon };
  }
  const icon = Object.hasOwn(IRREGULAR, name) ? IRREGULAR[name] : kebab(name);
  return { set: MUI_SET, name: STYLE_PREFIX[variant] + icon };
}

/** The MUI name and style of an Iconify icon, or null when MUI has no such icon. */
export function muiNameOf(ref: IconRef): { name: string; variant: MuiVariant } | null {
  if (ref.set !== MUI_SET) return null;
  const variant = MUI_VARIANTS.find((candidate) => ref.name.startsWith(STYLE_PREFIX[candidate]));
  if (!variant) return null;
  const icon = ref.name.slice(STYLE_PREFIX[variant].length);
  if (NOT_IN_MUI.has(icon)) return null;
  return { name: IRREGULAR_BY_ICON.get(icon) ?? pascal(icon), variant };
}

/** Every MUI name, given the icon names of the "ic" set. */
export function muiNames(icons: Iterable<string>): string[] {
  const names = new Set(Object.keys(SUBSTITUTES));
  for (const icon of icons) {
    if (!icon.startsWith(STYLE_PREFIX.filled)) continue;
    const mui = muiNameOf({ set: MUI_SET, name: icon });
    if (mui) names.add(mui.name);
  }
  return [...names].sort();
}
