import {useEffect, useRef, useState} from "react";
import useScrollFade from "./useScrollFade";

export interface TabsProps {
  tabs: string[],
  defaultTab: string,
  children: React.ReactNode
}

// The site's underline tab row (ChipGroup's `underline` skin).
function Tabs({tabs, defaultTab, children}: TabsProps) {
  const [activeTab, setActiveTab] = useState<string>(defaultTab)
  const rowRef = useRef<HTMLDivElement>(null)
  useScrollFade(rowRef)
  // On a narrow screen the row scrolls: keep the open tab in view.
  useEffect(() => {
    rowRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({block: 'nearest', inline: 'nearest'})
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
