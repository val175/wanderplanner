import { useEffect, useRef } from 'react'

/**
 * Runs `onOpen` once each time a dialog opens, e.g. to reset its form.
 *
 * Trip data changes while a dialog is open: someone else edits the trip, or our
 * own save comes back. A plain effect that depends on that data would run again
 * and wipe what the user is typing.
 */
export function useOnOpen(isOpen, onOpen) {
  const wasOpen = useRef(false)
  useEffect(() => {
    if (isOpen && !wasOpen.current) onOpen()
    wasOpen.current = isOpen
  })
}
