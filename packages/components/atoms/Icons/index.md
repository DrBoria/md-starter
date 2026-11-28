```jsx
import { LucideIcon } from ".";
import { Settings } from "lucide-react";

// The table (ICONS) ships exactly the icons this package renders. Every other
// icon — a lucide one the table does not map included — goes through `icon`.

<div>
  <div>
    <h2>Mapped icons (ICONS: 7)</h2>
    <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
      <LucideIcon name="ChevronDown" />
      <LucideIcon name="ChevronRight" />
      <LucideIcon name="ChevronUp" />
      <LucideIcon name="Copy" />
      <LucideIcon name="Home" />
      <LucideIcon name="Minimize2" />
      <LucideIcon name="X" />
    </div>
  </div>

  <div>
    <h2>Escape hatch (icon wins over name)</h2>
    <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
      <LucideIcon icon={Settings} />
      <LucideIcon name="X" icon={Settings} />
    </div>
  </div>

  <div>
    <h2>Colored and sized</h2>
    <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
      <LucideIcon name="Copy" color="#16a34a" />
      <LucideIcon name="Home" size="sm" />
      <LucideIcon name="Home" size="md" />
      <LucideIcon name="Home" size="lg" />
    </div>
  </div>
</div>
```
