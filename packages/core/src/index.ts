export { DEFAULT_LEGACY_INGEST_KEY, loadConfig, kafkaBrokers } from "./config.js";
export type { AppConfig } from "./config.js";

export {
  CACHE_KEY_VERSION,
  cacheKey,
  closeCache,
  createCache,
  getCache,
} from "./cache/index.js";
export type {
  Cache,
  CacheLog,
  CacheLogEntry,
  CacheMode,
  CacheOptions,
  CacheStats,
} from "./cache/index.js";

export * as schema from "./db/schema.js";
export { createDb, DEFAULT_DATABASE_URL } from "./db/client.js";
export type { Db, Sql } from "./db/client.js";

export { pickBoostBand, pickRule, pickThreshold, quoteEarn } from "./earn/quote.js";
export type {
  BoostBandInput,
  EarnQuote,
  EarnRuleInput,
  EarnThresholdInput,
  QuoteEarnInput,
} from "./earn/quote.js";
export { EarnRuleMissingError, quoteForPurchase } from "./earn/service.js";
export type { QuoteForPurchaseInput } from "./earn/service.js";

export { writeOutbox } from "./outbox/write.js";
export type { DbOrTx, OutboxEvent } from "./outbox/write.js";

export {
  InsufficientPointsError,
  creditWallet,
  creditWalletTx,
  debitWallet,
  debitWalletTx,
  getWallet,
  listLedger,
} from "./wallet/service.js";
export type { CreditInput, DebitInput, WalletMutation } from "./wallet/service.js";
export { TOPUP_MAX_CENTS, TOPUP_MIN_CENTS, topUpWallet, topUpWalletTx } from "./wallet/topup.js";
export type { TopUpInput, TopUpResult } from "./wallet/topup.js";
export {
  InsufficientFundsError,
  cashDebitExists,
  debitCash,
  debitCashTx,
  refundCash,
  refundCashTx,
} from "./wallet/spend.js";
export type { CashMovement, CashMovementInput } from "./wallet/spend.js";

export {
  classifyTier,
  createTier,
  deleteTier,
  listTiersWithCounts,
  tierConfigsForAccount,
  tierConfigsForGroup,
  updateTier,
} from "./tiers/service.js";
export type {
  CreateTierInput,
  DeleteTierInput,
  LoyaltyTierWithCount,
  UpdateTierInput,
} from "./tiers/service.js";

export {
  InvalidStateError,
  NotFoundError,
  SoldOutError,
  cancelReservation,
  checkInReservation,
  createReservation,
  listReservations,
} from "./booking/service.js";
export type { CreateReservationInput } from "./booking/service.js";

export {
  getLimits,
  recordSpend,
  recordSpendTx,
  resetDailySpend,
  setLimits,
  simulateSpend,
  topUpCheck,
  unlockMember,
} from "./limits/service.js";
export type {
  SetLimitsInput,
  SimulateSpendInput,
  SimulateSpendResult,
  SpendResult,
  TopUpDecision,
  UnlockMemberInput,
} from "./limits/service.js";
export { getPlayForecast } from "./limits/forecast.js";
export type { PlayForecast } from "./limits/forecast.js";

export {
  GAME_PLAY_POINTS_PER_100_CENTS,
  GamePlayConflictError,
  GamePlayInProgressError,
  GamePlayMemberNotFoundError,
  GamePlayPropertyNotFoundError,
  PlayBlockedError,
  newGamePlayKey,
  pointsForStake,
  recordGamePlay,
} from "./games/service.js";
export type { GamePlayResult, PlayBlockedReason, RecordGamePlayInput } from "./games/service.js";

export { hashPassword, verifyPassword } from "./auth/password.js";
export { authenticate, findAccount } from "./auth/service.js";
export { sessionCookie, signSession, verifySession } from "./auth/session.js";
export type { SessionClaims } from "./auth/session.js";
export type { AccountRole, AuthenticatedAccount } from "./auth/types.js";

export {
  changePassword,
  createTeamMember,
  deleteTeamMember,
  listTeam,
  registerGuest,
  setTeamMemberActive,
  updateProfile,
  updateTeamMember,
} from "./account/service.js";
export type {
  AccountStatus,
  ChangePasswordInput,
  CreateTeamMemberInput,
  DeleteTeamMemberInput,
  ListTeamInput,
  RegisterGuestInput,
  SetTeamMemberActiveInput,
  TeamMember,
  UpdateProfileInput,
  UpdateTeamMemberInput,
} from "./account/service.js";
export { createVenue, deleteVenue, updateVenue } from "./account/venue.js";
export type {
  CreateVenueInput,
  DeleteVenueInput,
  UpdateVenueInput,
  VenueKind,
} from "./account/venue.js";

export { claimIdempotency, completeIdempotency } from "./idempotency/service.js";
export type { ClaimInput, ClaimResult } from "./idempotency/service.js";

export {
  REDEMPTION_TTL_DAYS,
  getPerkVoucher,
  listPerkVouchers,
  markPerkVoucherRedeemed,
  redeemPerk,
  toPerkVoucherView,
} from "./perks/service.js";
export type {
  MarkPerkVoucherRedeemedInput,
  MarkPerkVoucherRedeemedResult,
  PerkRedemptionRow,
  PerkRedemptionStatus,
  PerkRow,
  PerkVoucherView,
  RedeemPerkInput,
  RedeemPerkResult,
} from "./perks/service.js";

export {
  createProperty,
  deleteProperty,
  listPropertiesWithRates,
  readPropertyWithRates,
  setPropertyCoinsOffer,
  updateProperty,
} from "./property/service.js";
export type {
  CreatePropertyInput,
  DeletePropertyInput,
  ListPropertiesOptions,
  PropertyWithRates,
  SetPropertyCoinsOfferInput,
  UpdatePropertyInput,
} from "./property/service.js";

export {
  getGroupDashboard,
  getPropertyEarnings,
  listAuditLogs,
  listPropertyReservations,
} from "./analytics/service.js";
export type {
  AuditLogEntry,
  GroupDashboard,
  PropertyDashboard,
  PropertyEarnings,
  PropertyReservation,
  RevenueByKind,
} from "./analytics/service.js";

export const CORE_VERSION = "0.1.0";
