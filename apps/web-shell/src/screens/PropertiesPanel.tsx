import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Icon,
  Input,
  Label,
  Select,
  Separator,
  ShadcnButton as Button,
  color,
} from "@resort/ui";

import {
  adminQueryKeys,
  createProperty,
  deleteProperty,
  fetchAllProperties,
  setPropertyCoinsOffer,
  updateProperty,
} from "../lib/admin.js";
import { shellQueryKeys, type Property, type PropertyStatus } from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import { LoadingRegion, RowSkeletons } from "../components/Skeletons.js";
import {
  EmptyRow,
  PageHeader,
  coinsPerDollarLabel,
  occupancyLabel,
  offerBadgeLabel,
  ratioLabel,
} from "./shared.js";

const STATUS_LABEL: Record<PropertyStatus, string> = {
  ACTIVE: "Active",
  PAUSED: "Paused",
  ARCHIVED: "Archived",
};

function refreshAll(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: adminQueryKeys.properties });
  void queryClient.invalidateQueries({ queryKey: shellQueryKeys.properties });
  void queryClient.invalidateQueries({ queryKey: adminQueryKeys.groupDashboard });
}

function PropertyRow({ property }: { property: Property }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [name, setName] = useState(property.name);
  const [timezone, setTimezone] = useState(property.timezone);
  const [currency, setCurrency] = useState(property.currency);
  const [status, setStatus] = useState<PropertyStatus>(property.status);
  const [occupancy, setOccupancy] = useState(
    property.occupancyPct === null ? "" : String(property.occupancyPct),
  );
  const [offerTitle, setOfferTitle] = useState(property.offerTitle ?? "");

  const [coins, setCoins] = useState(String(property.baseCoinsPerDollar));
  const [boost, setBoost] = useState(String(property.boostMultiplier));

  const updateMutation = useMutation({
    mutationFn: updateProperty,
    onSuccess: () => {
      setEditing(false);
      refreshAll(queryClient);
    },
  });

  const offerMutation = useMutation({
    mutationFn: setPropertyCoinsOffer,
    onSuccess: () => refreshAll(queryClient),
  });

  const archiveMutation = useMutation({
    mutationFn: updateProperty,
    onSuccess: () => {
      setConfirmArchive(false);
      refreshAll(queryClient);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProperty,
    onSuccess: () => {
      setConfirmDelete(false);
      refreshAll(queryClient);
    },
  });

  const parsedOccupancy = occupancy.trim().length === 0 ? null : Number(occupancy);
  const occupancyValid =
    parsedOccupancy === null || (Number.isFinite(parsedOccupancy) && parsedOccupancy >= 0 && parsedOccupancy <= 100);
  const parsedCoins = Number(coins);
  const parsedBoost = Number(boost);
  const offerValid =
    Number.isFinite(parsedCoins) &&
    parsedCoins > 0 &&
    Number.isFinite(parsedBoost) &&
    parsedBoost >= 1 &&
    parsedBoost <= 3;

  const offer = offerBadgeLabel(property);
  const error =
    updateMutation.error ?? offerMutation.error ?? archiveMutation.error ?? deleteMutation.error;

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
            <span style={{ fontWeight: 700, fontSize: 14.5 }}>{property.name}</span>
            <Badge variant={property.status === "ACTIVE" ? "success" : "yellow"}>
              {STATUS_LABEL[property.status]}
            </Badge>
            <Badge variant="orange">{coinsPerDollarLabel(property.effectiveCoinsPerDollar)}</Badge>
            {offer ? <Badge variant="quiet">{offer}</Badge> : null}
          </span>
          <span style={{ fontSize: 12, color: color.ink400 }}>
            /{property.slug} · {property.timezone} · {property.currency} ·{" "}
            {occupancyLabel(property.occupancyPct)} occupancy
          </span>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setConfirmArchive(false);
              setConfirmDelete(false);
              setEditing((next) => !next);
            }}
          >
            <Icon name="edit" size={14} />
            {editing ? "Cancel" : "Edit"}
          </Button>
          {confirmArchive ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={archiveMutation.isPending}
              onClick={() =>
                archiveMutation.mutate({
                  propertyId: property.id,
                  status: property.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED",
                })
              }
            >
              {archiveMutation.isPending
                ? "Saving…"
                : property.status === "ARCHIVED"
                  ? "Confirm restore"
                  : "Confirm archive"}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setConfirmDelete(false);
                setConfirmArchive(true);
              }}
            >
              <Icon name="building" size={14} />
              {property.status === "ARCHIVED" ? "Restore" : "Archive"}
            </Button>
          )}
          {confirmDelete ? (
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(property.id)}
            >
              {deleteMutation.isPending ? "Deleting…" : "Confirm delete"}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Delete ${property.name}`}
              onClick={() => {
                setConfirmArchive(false);
                setConfirmDelete(true);
              }}
            >
              <Icon name="trash" size={14} />
              Delete
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <div style={{ display: "grid", gap: 12 }}>
          <div className="hd-form-grid">
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`property-name-${property.id}`}>Name</Label>
              <Input
                id={`property-name-${property.id}`}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`property-timezone-${property.id}`}>Timezone</Label>
              <Input
                id={`property-timezone-${property.id}`}
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`property-currency-${property.id}`}>Currency</Label>
              <Input
                id={`property-currency-${property.id}`}
                value={currency}
                maxLength={3}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`property-status-${property.id}`}>Status</Label>
              <Select
                id={`property-status-${property.id}`}
                value={status}
                onChange={(event) => setStatus(event.target.value as PropertyStatus)}
              >
                <option value="ACTIVE">Active</option>
                <option value="PAUSED">Paused</option>
                <option value="ARCHIVED">Archived</option>
              </Select>
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`property-occupancy-${property.id}`}>Occupancy %</Label>
              <Input
                id={`property-occupancy-${property.id}`}
                type="number"
                min={0}
                max={100}
                value={occupancy}
                onChange={(event) => setOccupancy(event.target.value)}
                placeholder="Optional"
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`property-offer-${property.id}`}>Offer title</Label>
              <Input
                id={`property-offer-${property.id}`}
                value={offerTitle}
                onChange={(event) => setOfferTitle(event.target.value)}
                placeholder="Gold Rush"
              />
            </div>
            <Button
              variant="secondary"
              disabled={
                !occupancyValid || name.trim().length < 2 || updateMutation.isPending
              }
              onClick={() =>
                updateMutation.mutate({
                  propertyId: property.id,
                  name: name.trim(),
                  timezone: timezone.trim(),
                  currency: currency.trim(),
                  status,
                  ...(occupancy.trim().length === 0 ? {} : { occupancyPct: parsedOccupancy ?? 0 }),
                  offerTitle: offerTitle.trim(),
                })
              }
            >
              {updateMutation.isPending ? "Saving…" : "Save property"}
            </Button>
          </div>

          <Separator />

          <div className="hd-form-grid">
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`property-coins-${property.id}`}>Coins / ₹1</Label>
              <Input
                id={`property-coins-${property.id}`}
                type="number"
                min={0.01}
                step="0.01"
                value={coins}
                onChange={(event) => setCoins(event.target.value)}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`property-boost-${property.id}`}>Boost ×</Label>
              <Input
                id={`property-boost-${property.id}`}
                type="number"
                min={1}
                max={3}
                step="0.1"
                value={boost}
                onChange={(event) => setBoost(event.target.value)}
              />
            </div>
            <Button
              variant="primary"
              disabled={!offerValid || offerMutation.isPending}
              onClick={() =>
                offerMutation.mutate({
                  propertyId: property.id,
                  coinsPerDollar: parsedCoins,
                  boostMultiplier: parsedBoost,
                  ...(offerTitle.trim().length > 0 ? { offerTitle: offerTitle.trim() } : {}),
                })
              }
            >
              {offerMutation.isPending ? "Applying…" : "Save coins offer"}
            </Button>
          </div>
          <p style={{ margin: 0, fontSize: 11.5, color: color.ink400 }}>
            Base {ratioLabel(property.baseCoinsPerDollar)} coins / ₹1 · effective{" "}
            {coinsPerDollarLabel(property.effectiveCoinsPerDollar)}
          </p>
        </div>
      ) : null}

      {error ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
          {describeError(error)}
        </p>
      ) : null}
    </li>
  );
}

export function PropertiesPanel() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [currency, setCurrency] = useState("INR");
  const [baseCoins, setBaseCoins] = useState("10");

  const propertiesQuery = useQuery({
    queryKey: adminQueryKeys.properties,
    queryFn: fetchAllProperties,
    staleTime: 20_000,
  });

  const createMutation = useMutation({
    mutationFn: createProperty,
    onSuccess: () => {
      setName("");
      setSlug("");
      refreshAll(queryClient);
    },
  });

  const parsedBase = Number(baseCoins);
  const valid =
    name.trim().length >= 2 &&
    Number.isFinite(parsedBase) &&
    parsedBase > 0 &&
    currency.trim().length === 3;

  const submit = (): void => {
    if (!valid) return;
    createMutation.mutate({
      name: name.trim(),
      ...(slug.trim().length > 0 ? { slug: slug.trim() } : {}),
      timezone: timezone.trim(),
      currency: currency.trim(),
      baseCoinsPerDollar: parsedBase,
    });
  };

  const properties = propertiesQuery.data ?? [];

  return (
    <div className="hd-grid">
      <PageHeader
        eyebrow="Properties"
        title="Portfolio"
        description="Create properties, set earn rates and retire a resort from the guest list."
      />

      <Card>
        <CardHeader>
          <CardTitle>Add property</CardTitle>
        </CardHeader>
        <CardContent style={{ display: "grid", gap: 12 }}>
          <div className="hd-form-grid">
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="property-new-name">Name</Label>
              <Input
                id="property-new-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Palm Cove Goa"
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="property-new-slug">Slug</Label>
              <Input
                id="property-new-slug"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                placeholder="palm-cove-goa"
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="property-new-timezone">Timezone</Label>
              <Input
                id="property-new-timezone"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="property-new-currency">Currency</Label>
              <Input
                id="property-new-currency"
                value={currency}
                maxLength={3}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor="property-new-coins">Coins / ₹1</Label>
              <Input
                id="property-new-coins"
                type="number"
                min={0.01}
                step="0.01"
                value={baseCoins}
                onChange={(event) => setBaseCoins(event.target.value)}
              />
            </div>
            <Button
              className="hd-form-span-2"
              variant="primary"
              disabled={!valid || createMutation.isPending}
              onClick={submit}
            >
              <Icon name="plus" size={16} />
              {createMutation.isPending ? "Creating…" : "Create property"}
            </Button>
          </div>
          {createMutation.isError ? (
            <p role="alert" style={{ margin: 0, fontSize: 12.5, color: color.red }}>
              {describeError(createMutation.error)}
            </p>
          ) : null}
          {createMutation.isSuccess ? (
            <p role="status" style={{ margin: 0, fontSize: 12.5, color: color.green }}>
              Property created.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All properties</CardTitle>
        </CardHeader>
        <CardContent style={{ paddingTop: 4 }}>
          <Separator />
          {propertiesQuery.isPending ? (
            <LoadingRegion label="Loading properties">
              <RowSkeletons rows={4} />
            </LoadingRegion>
          ) : null}
          {propertiesQuery.isError ? (
            <EmptyRow>{describeError(propertiesQuery.error)}</EmptyRow>
          ) : null}
          {propertiesQuery.isSuccess && properties.length === 0 ? (
            <EmptyRow>No properties yet.</EmptyRow>
          ) : null}
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {properties.map((property) => (
              <PropertyRow key={property.id} property={property} />
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
