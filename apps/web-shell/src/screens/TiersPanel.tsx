import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Icon,
  Input,
  Label,
  Separator,
  ShadcnButton as Button,
  color,
} from "@resort/ui";

import {
  adminQueryKeys,
  createLoyaltyTier,
  deleteLoyaltyTier,
  fetchLoyaltyTiers,
  sortTiersAscending,
  tierMemberCountLabel,
  tierTitle,
  updateLoyaltyTier,
  validateTierDraft,
  type LoyaltyTier,
} from "../lib/admin.js";
import { describeError } from "../lib/graphql.js";
import { LoadingRegion, RowSkeletons } from "../components/Skeletons.js";
import { EmptyRow, PageHeader, PanelMessage, SectionCard, pointsLabel } from "./shared.js";

/** Full-width fields on a phone, two columns only when the card is wide. */
const FIELD_GRID_STYLE = {
  display: "grid",
  gap: 10,
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
} as const;

function TierRow({ tier, tiers }: { tier: LoyaltyTier; tiers: readonly LoyaltyTier[] }) {
  const queryClient = useQueryClient();
  const originalName = tierTitle(tier.name);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState(originalName);
  const [threshold, setThreshold] = useState(String(tier.minTierCredits));

  const titleId = useId();
  const descriptionId = useId();

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: adminQueryKeys.tiers });
  };

  const saveMutation = useMutation({
    mutationFn: updateLoyaltyTier,
    onSuccess: () => {
      setEditing(false);
      refresh();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteLoyaltyTier,
    onSuccess: () => {
      setConfirming(false);
      refresh();
    },
  });

  const validation = validateTierDraft({ name, threshold }, tiers, tier.id);
  const nameChanged = validation.ok && validation.name !== originalName;
  const thresholdChanged = validation.ok && validation.minTierCredits !== tier.minTierCredits;
  const changed = validation.ok && (nameChanged || thresholdChanged);

  // The base rung is what every wallet falls back to, and a ladder with no
  // rungs cannot classify anyone; the server refuses both, so preview it.
  const protectedReason =
    tier.minTierCredits === 0
      ? "The 0-credit base tier cannot be deleted."
      : tiers.length <= 1
        ? "The last remaining tier cannot be deleted."
        : null;

  const closeDelete = (): void => {
    setConfirming(false);
    deleteMutation.reset();
  };

  return (
    <li
      style={{
        display: "grid",
        gap: 10,
        padding: "14px 0",
        borderBottom: "1px solid var(--hd-hairline)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="hd-break" style={{ fontWeight: 700, fontSize: 14.5 }}>
              {tierTitle(tier.name)}
            </span>
            <Badge variant="orange">{pointsLabel(tier.minTierCredits)} credits</Badge>
            {tier.minTierCredits === 0 ? <Badge variant="quiet">Base</Badge> : null}
          </span>
          <span style={{ fontSize: 12, color: color.ink400 }}>
            {tierMemberCountLabel(tier.memberCount)}
          </span>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setConfirming(false);
              setEditing((next) => !next);
            }}
          >
            <Icon name="edit" size={14} />
            {editing ? "Cancel" : "Edit"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Delete ${tierTitle(tier.name)}`}
            onClick={() => {
              setEditing(false);
              setConfirming(true);
            }}
          >
            <Icon name="trash" size={14} />
            Delete
          </Button>
        </div>
      </div>

      {editing ? (
        <div style={FIELD_GRID_STYLE}>
          <div style={{ display: "grid", gap: 4 }}>
            <Label htmlFor={`tier-name-${tier.id}`}>Name</Label>
            <Input
              id={`tier-name-${tier.id}`}
              value={name}
              maxLength={32}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <Label htmlFor={`tier-threshold-${tier.id}`}>Starts at (tier credits)</Label>
            <Input
              id={`tier-threshold-${tier.id}`}
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
            />
          </div>
          <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
            {validation.ok || validation.nameError === null ? null : (
              <p role="alert" style={{ margin: 0, fontSize: 11.5, color: color.red }}>
                {validation.nameError}
              </p>
            )}
            {validation.ok || validation.thresholdError === null ? null : (
              <p role="alert" style={{ margin: 0, fontSize: 11.5, color: color.red }}>
                {validation.thresholdError}
              </p>
            )}
            {saveMutation.isError ? (
              <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
                {describeError(saveMutation.error)}
              </p>
            ) : null}
            <Button
              variant="secondary"
              disabled={!changed || saveMutation.isPending}
              onClick={() => {
                if (!validation.ok) return;
                saveMutation.mutate({
                  tierId: tier.id,
                  ...(nameChanged ? { name: validation.name } : {}),
                  ...(thresholdChanged ? { minTierCredits: validation.minTierCredits } : {}),
                });
              }}
            >
              {saveMutation.isPending ? "Saving…" : "Save tier"}
            </Button>
          </div>
        </div>
      ) : null}

      <Dialog
        open={confirming}
        onOpenChange={(next) => {
          if (!next) closeDelete();
        }}
      >
        <DialogContent aria-labelledby={titleId} aria-describedby={descriptionId}>
          <DialogHeader>
            <DialogTitle id={titleId}>Delete {originalName}?</DialogTitle>
            <DialogDescription id={descriptionId}>
              Deleting a tier reclassifies its members against the remaining ladder.
            </DialogDescription>
          </DialogHeader>

          {protectedReason ? (
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: color.ink600 }}>
              {protectedReason}
            </p>
          ) : null}
          {deleteMutation.isError ? (
            <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
              {describeError(deleteMutation.error)}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" onClick={closeDelete}>
              {protectedReason ? "Close" : "Cancel"}
            </Button>
            {protectedReason ? null : (
              <Button
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(tier.id)}
              >
                {deleteMutation.isPending ? "Deleting…" : "Delete tier"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}

export function TiersPanel() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [threshold, setThreshold] = useState("");

  const tiersQuery = useQuery({
    queryKey: adminQueryKeys.tiers,
    queryFn: fetchLoyaltyTiers,
    staleTime: 20_000,
  });

  const tiers = sortTiersAscending(tiersQuery.data ?? []);

  const createMutation = useMutation({
    mutationFn: createLoyaltyTier,
    onSuccess: () => {
      setName("");
      setThreshold("");
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.tiers });
    },
  });

  const validation = validateTierDraft({ name, threshold }, tiers);
  const canSubmit = validation.ok && name.trim().length > 0 && threshold.trim().length > 0;

  const submit = (): void => {
    if (!validation.ok) return;
    createMutation.mutate({ name: validation.name, minTierCredits: validation.minTierCredits });
  };

  return (
    <div className="hd-grid">
      <PageHeader
        eyebrow="Loyalty"
        title="Loyalty tiers"
        description="Tier credits are lifetime qualifying points, separate from the spendable balance. Members hold the highest tier whose threshold their credits have reached, and higher tiers can earn bonus points on eligible spend. A change reclassifies every member immediately."
      />

      <SectionCard
        title="Add tier"
        description="Applies to every property in the group."
      >
        <div style={FIELD_GRID_STYLE}>
          <div style={{ display: "grid", gap: 4 }}>
            <Label htmlFor="tier-new-name">Name</Label>
            <Input
              id="tier-new-name"
              value={name}
              maxLength={32}
              placeholder="Platinum"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <Label htmlFor="tier-new-threshold">Starts at (tier credits)</Label>
            <Input
              id="tier-new-threshold"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder="75000"
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
            />
          </div>
        </div>

        {name.trim().length > 0 || threshold.trim().length > 0 ? (
          <>
            {validation.ok || validation.nameError === null ? null : (
              <p role="alert" style={{ margin: 0, fontSize: 11.5, color: color.red }}>
                {validation.nameError}
              </p>
            )}
            {validation.ok || validation.thresholdError === null ? null : (
              <p role="alert" style={{ margin: 0, fontSize: 11.5, color: color.red }}>
                {validation.thresholdError}
              </p>
            )}
          </>
        ) : null}
        {createMutation.isError ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: color.red }}>
            {describeError(createMutation.error)}
          </p>
        ) : null}
        {createMutation.isSuccess ? (
          <p role="status" style={{ margin: 0, fontSize: 12.5, color: color.green }}>
            Tier added.
          </p>
        ) : null}

        <Button
          variant="primary"
          disabled={!canSubmit || createMutation.isPending}
          onClick={submit}
        >
          <Icon name="plus" size={16} />
          {createMutation.isPending ? "Adding…" : "Add tier"}
        </Button>
      </SectionCard>

      <SectionCard title="Tier ladder">
        <Separator />
        {tiersQuery.isPending ? (
          <LoadingRegion label="Loading loyalty tiers">
            <RowSkeletons rows={4} />
          </LoadingRegion>
        ) : null}
        {tiersQuery.isError ? (
          <PanelMessage
            tone="danger"
            title="Tiers did not load"
            detail={describeError(tiersQuery.error)}
            action={
              <Button
                variant="ghost"
                size="sm"
                disabled={tiersQuery.isFetching}
                onClick={() => void tiersQuery.refetch()}
              >
                {tiersQuery.isFetching ? "Retrying…" : "Retry"}
              </Button>
            }
          />
        ) : null}
        {tiersQuery.isSuccess && tiers.length === 0 ? (
          <EmptyRow>No tiers configured yet.</EmptyRow>
        ) : null}
        {tiers.length > 0 ? (
          <>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {tiers.map((tier) => (
                <TierRow key={tier.id} tier={tier} tiers={tiers} />
              ))}
            </ul>
            <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.4, color: color.ink400 }}>
              The 0-credit base tier and the last remaining tier cannot be deleted.
            </p>
          </>
        ) : null}
      </SectionCard>
    </div>
  );
}
