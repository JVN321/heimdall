import { createContext, forwardRef, useContext } from "react";
import type { ButtonHTMLAttributes, HTMLAttributes } from "react";

import { cn } from "../../lib/utils.js";

type TabsContextValue = {
  value: string;
  onValueChange: (value: string) => void;
};

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext(): TabsContextValue | null {
  return useContext(TabsContext);
}

export interface TabsProps extends Omit<HTMLAttributes<HTMLDivElement>, "defaultValue"> {
  /** Controlled active tab value. */
  value: string;
  onValueChange: (value: string) => void;
}

export function Tabs({ value, onValueChange, className, children, ...props }: TabsProps) {
  return (
    <TabsContext.Provider value={{ value, onValueChange }}>
      <div className={cn("hd-ui-tabs", className)} {...props}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export function TabsList({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div role="tablist" className={cn("hd-ui-tabs-list", className)} {...props} />;
}

export interface TabsTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
  /** Standalone override for the active state (used by the legacy `Segmented`). */
  active?: boolean;
}

/**
 * Inside `<Tabs>` the active state comes from context. Standalone the caller
 * controls it via `active`.
 */
export const TabsTrigger = forwardRef<HTMLButtonElement, TabsTriggerProps>(
  ({ value, className, onClick, active: activeProp, ...props }, ref) => {
    const context = useTabsContext();
    const active = context ? context.value === value : Boolean(activeProp);
    return (
      <button
        ref={ref}
        type="button"
        role="tab"
        aria-selected={active}
        data-state={active ? "active" : "inactive"}
        onClick={(event) => {
          context?.onValueChange(value);
          onClick?.(event);
        }}
        className={cn("hd-ui-tabs-trigger", className)}
        {...props}
      />
    );
  },
);
TabsTrigger.displayName = "TabsTrigger";

export interface TabsContentProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
}

export const TabsContent = forwardRef<HTMLDivElement, TabsContentProps>(
  ({ value, className, ...props }, ref) => {
    const context = useTabsContext();
    if (context && context.value !== value) return null;
    return <div ref={ref} role="tabpanel" className={cn("hd-ui-tabs-content", className)} {...props} />;
  },
);
TabsContent.displayName = "TabsContent";
