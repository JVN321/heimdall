import { Icon } from "@resort/ui";

import type { TabDef, TabId } from "../shell/nav.js";

export function TabBar({
  tabs,
  active,
  onSelect,
}: {
  tabs: readonly TabDef[];
  active: TabId;
  onSelect: (tab: TabId) => void;
}) {
  return (
    <nav className="hd-tabbar" aria-label="Main">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className="hd-tab"
          aria-current={active === tab.id ? "page" : undefined}
          onClick={() => onSelect(tab.id)}
        >
          <span className="hd-tab-mark">
            <Icon name={tab.icon} size={21} />
          </span>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
