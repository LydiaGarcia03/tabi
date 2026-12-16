import type { CSSProperties, ReactNode } from 'react'
import { Icon } from '../Icon'
import { useSwipeRow } from '../../useSwipeRow'
import { t } from '../../i18n/t'

/** A row of "The day": swiped to the right it is ticked as visited, swiped again unticked. */
export function SwipeRow({ visited, onToggle, className, children }: { visited: boolean; onToggle: () => void; className: string; children: ReactNode }) {
  const { dx, handlers } = useSwipeRow(onToggle)
  return (
    <li className={`swipe-row ${className}${dx ? ' swiping' : ''}`} style={{ '--dx': `${dx}px` } as CSSProperties} {...handlers}>
      <span className={`swipe-under${visited ? ' undo' : ''}`} aria-hidden="true">
        {visited ? (
          t('Not visited')
        ) : (
          <>
            <Icon name="check" size={16} /> {t('Visited')}
          </>
        )}
      </span>
      <div className="swipe-content">{children}</div>
    </li>
  )
}
