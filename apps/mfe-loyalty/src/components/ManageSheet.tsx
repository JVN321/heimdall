import { useState } from "react";

import { Sheet, Tabs, TabsContent, TabsList, TabsTrigger } from "@resort/ui";

import type { Property } from "../lib/api.js";
import { OccupancySection } from "./OccupancySection.js";
import { TeamSection } from "./TeamSection.js";
import { VenuesSection } from "./VenuesSection.js";

export type ManageSheetProps = {
  open: boolean;
  onClose: () => void;
  role: "PROPERTY_ADMIN" | "GROUP_ADMIN";
  propertyId?: string;
  property?: Property;
  properties: Property[];
  accountId?: string;
};

type ManageTab = "occupancy" | "team" | "venues";

const TABS: { id: ManageTab; label: string }[] = [
  { id: "occupancy", label: "Occupancy" },
  { id: "team", label: "Team" },
  { id: "venues", label: "Venues" },
];

/**
 * The admin console behind one ghost button: occupancy, team and venues live
 * here so the member wallet stays the screen. Mounting a tab is what fires its
 * query — opening the sheet costs nothing.
 */
export function ManageSheet({
  open,
  onClose,
  role,
  propertyId,
  property,
  properties,
  accountId,
}: ManageSheetProps) {
  const [tab, setTab] = useState<ManageTab>("occupancy");

  return (
    <Sheet open={open} title="Manage" onClose={onClose}>
      <Tabs
        value={tab}
        onValueChange={(next) => setTab(next as ManageTab)}
        aria-label="Manage sections"
      >
        <TabsList>
          {TABS.map((option) => (
            <TabsTrigger key={option.id} value={option.id}>
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="occupancy" style={{ marginTop: 14 }}>
          <OccupancySection propertyId={propertyId} property={property} role={role} />
        </TabsContent>
        <TabsContent value="team" style={{ marginTop: 14 }}>
          <TeamSection
            role={role}
            propertyId={propertyId}
            properties={properties}
            accountId={accountId}
          />
        </TabsContent>
        <TabsContent value="venues" style={{ marginTop: 14 }}>
          <VenuesSection role={role} propertyId={propertyId} properties={properties} />
        </TabsContent>
      </Tabs>
    </Sheet>
  );
}
