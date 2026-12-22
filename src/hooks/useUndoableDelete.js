import { useCallback } from 'react'
import { useTripContext } from '../context/TripContext'
import { ACTIONS } from '../state/tripReducer'
import { triggerHaptic } from '../utils/haptics'

/**
 * Dispatches a delete right away and offers Undo in the toast.
 * Undo brings the item back without touching edits made in the meantime.
 *
 * @returns {(action: object, name: string) => void}
 */
export function useUndoableDelete() {
  const { activeTrip, dispatch, showToast } = useTripContext()
  return useCallback((action, name) => {
    triggerHaptic('medium')
    dispatch(action)
    showToast(`Deleted ${name}`, 'info', {
      label: 'Undo',
      onClick: () => dispatch({ type: ACTIONS.UNDO_TRIP_ACTION, payload: { before: activeTrip, action } }),
    })
  }, [activeTrip, dispatch, showToast])
}
