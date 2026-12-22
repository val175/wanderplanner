import { Trash2 } from 'lucide-react'
import { ACTIONS } from '../../../state/tripReducer'
import { getCategory } from '../../../constants/categories'
import { calculateTransitConflict } from '../../../utils/tripGeo'
import { getConflicts, getLocationDetails } from './itineraryUtils'

/** A day's activities on phones, where the table has no room for names. */
export default function DayActivityList({ day, isReadOnly, onOpen, onDelete }) {
  const activities = day.activities || []
  if (activities.length === 0) {
    return <p className="px-4 py-5 text-sm text-text-muted">Nothing planned yet.</p>
  }

  return (
    <ul className="divide-y divide-border/40">
      {activities.map((activity, index) => {
        const next = activities[index + 1]
        const category = getCategory(activity.category)
        const place = getLocationDetails(activity.location).label
        const overlaps = getConflicts(activities, activity.time, activity.endTime, activity.id).length > 0
        const transit = next ? calculateTransitConflict(activity, next) : null
        const name = activity.name || 'Untitled'
        return (
            <li key={activity.id} id={`activity-${activity.id}`} className="flex items-stretch">
              <button
                onClick={() => onOpen(activity)}
                className="flex flex-1 min-w-0 gap-3 px-4 py-3 text-left active:bg-bg-hover transition-colors focus-ring"
              >
                <span className="w-12 shrink-0 tabular-nums">
                  <span className="block text-sm font-semibold text-text-primary">{activity.time || '—'}</span>
                  {activity.endTime && <span className="block text-xs text-text-muted">{activity.endTime}</span>}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-text-primary break-words">
                    {activity.emoji || category.emoji} {name}
                  </span>
                  {place && <span className="block text-xs text-text-muted truncate">{place}</span>}
                  {activity.notes && <span className="block text-xs text-text-muted line-clamp-2">{activity.notes}</span>}
                  {overlaps && <span className="block text-xs font-semibold text-warning">Overlaps another activity</span>}
                  {(activity.transit || transit?.hasConflict) && (
                    <span className="block text-xs text-text-muted mt-1">
                      {activity.transit && `${activity.transitEmoji || '🚕'} ${activity.transit}`}
                      {transit?.hasConflict && (
                        <span className="font-semibold text-warning"> {transit.requiredTransitMins}m needed to reach the next stop</span>
                      )}
                    </span>
                  )}
                </span>
              </button>
              {!isReadOnly && (
                <button
                  onClick={() => onDelete({ type: ACTIONS.DELETE_ACTIVITY, payload: { dayId: day.id, activityId: activity.id } }, `"${name}"`)}
                  aria-label={`Delete ${name}`}
                  className="w-11 shrink-0 flex items-start justify-center pt-3.5 text-text-muted active:text-danger focus-ring"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </li>
        )
      })}
    </ul>
  )
}
