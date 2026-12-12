// Legacy primitives (kept for downstream compat until Wave 3)
export { Button } from "./Button.js";
export { BrandMark, Wordmark } from "./BrandMark.js";
export { Card, Pill, type CardTone, type PillTone } from "./Card.js";
export { Icon, type IconName, type IconProps } from "./Icon.js";
export { ProgressBar, type BarTone } from "./ProgressBar.js";
export { Segmented, type SegmentOption } from "./Segmented.js";
export { Sheet } from "./Sheet.js";

// Theme machinery
export {
  DesignStyles,
  ThemeToggle,
  THEME_STORAGE_KEY,
  bootstrapTheme,
  readStoredTheme,
  resolveTheme,
  setTheme,
  useTheme,
} from "./theme.js";
export {
  border,
  color,
  font,
  glass,
  lightPalette,
  palette,
  radius,
  shadow,
  space,
  themeCss,
  typeScale,
  typeScale as type,
  type ThemeMode,
} from "./tokens.js";

// shadcn/ui primitives (`.hd-ui-*` classes, no Tailwind needed)
export { Button as ShadcnButton, buttonVariants, type ButtonProps } from "./components/ui/button.js";
export {
  Card as ShadcnCard,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  type CardProps,
  type CardTone as ShadcnCardTone,
} from "./components/ui/card.js";
export { Badge, badgeVariants, type BadgeProps } from "./components/ui/badge.js";
export { Input, type InputProps } from "./components/ui/input.js";
export { Label, type LabelProps } from "./components/ui/label.js";
export { Select, type SelectProps } from "./components/ui/select.js";
export {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type TabsContentProps,
  type TabsProps,
  type TabsTriggerProps,
} from "./components/ui/tabs.js";
export {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type DialogProps,
} from "./components/ui/dialog.js";
export { Progress, type ProgressProps, type ProgressTone } from "./components/ui/progress.js";
export { Separator, type SeparatorProps } from "./components/ui/separator.js";
export { Alert, AlertDescription, AlertTitle } from "./components/ui/alert.js";
export { Skeleton, SkeletonCard, SkeletonText } from "./components/ui/skeleton.js";
export type {
  SkeletonCardProps,
  SkeletonProps,
  SkeletonTextProps,
} from "./components/ui/skeleton.js";
export { DropdownMenu } from "./components/ui/dropdown-menu.js";
export type {
  DropdownMenuGroup,
  DropdownMenuOption,
  DropdownMenuProps,
} from "./components/ui/dropdown-menu.js";
export {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./components/ui/table.js";

// Utilities + backgrounds
export { cn } from "./lib/utils.js";
export {
  AmbientBackground,
  GRAINIENT_PALETTE,
  type AmbientBackgroundProps,
} from "./backgrounds/AmbientBackground.js";
export { GrainientPattern, type GrainientPatternProps } from "./backgrounds/GrainientPattern.js";

// Runtime helpers
export {
  TRANSPORT_EVENT,
  apiUrl,
  authHeaders,
  clearSessionToken,
  eventsUrl,
  getApiBase,
  getEventsBase,
  getSessionToken,
  isNativeApp,
  setRuntimeApiBase,
  setSessionToken,
  usesBearerTransport,
  type NativeBridgeLike,
} from "./runtime.js";
