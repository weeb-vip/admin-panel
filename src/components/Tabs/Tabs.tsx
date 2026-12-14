import {useEffect, useRef, useState} from "react";
import useScrollFade, {revealScrollLeft} from "./useScrollFade";

export interface TabsProps {
  tabs: string[],
  // The open tab at first, and again whenever it changes (a page passing the
  // ?tab param keeps the row in step with the URL).
  defaultTab: string,
  children: React.ReactNode
}

// The tab to show after a render: a changed default wins; otherwise the
// one the user picked, while it still exists.
export function nextActiveTab(tabs: string[], active: string, prevDefault: string, defaultTab: string): string {
  if (defaultTab !== prevDefault) return defaultTab
  return tabs.includes(active) ? active : defaultTab
}

// The site's underline tab row (ChipGroup's `underline` skin).
function Tabs({tabs, defaultTab, children}: TabsProps) {
  const [activeTab, setActiveTab] = useState<string>(defaultTab)
  const [prevDefault, setPrevDefault] = useState(defaultTab)
  const next = nextActiveTab(tabs, activeTab, prevDefault, defaultTab)
  if (next !== activeTab || prevDefault !== defaultTab) {
    // Adjusting state while rendering, as React's docs describe for
    // following a prop: no extra paint with the old tab.
    setActiveTab(next)
    setPrevDefault(defaultTab)
  }
  const rowRef = useRef<HTMLDivElement>(null)
  useScrollFade(rowRef)
  // On a narrow screen the row scrolls: keep the open tab in view by moving
  // the row alone (scrollIntoView would scroll the page too).
  useEffect(() => {
    const row = rowRef.current
    const tab = row?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!row || !tab) return
    const start = tab.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft
    const left = revealScrollLeft(row.scrollLeft, row.clientWidth, start, start + tab.offsetWidth)
    if (left !== row.scrollLeft) row.scrollLeft = left
  }, [activeTab])
  return (
    <div className="flex flex-col min-w-0">
      <div ref={rowRef} className="tabs-underline" role="tablist">
        {tabs.map((tab) => {
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              className={`tab-underline ${activeTab === tab ? 'selected' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          )
        })}
      </div>
      <div className="flex flex-col" role="tabpanel">
        { /* @ts-ignore */}
        {[...children][tabs.indexOf(activeTab)]}
      </div>
    </div>
  )
}

export default Tabs;
