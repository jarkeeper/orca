import { useMemo, useState } from 'react'
import type { OnboardingState } from '../../../../shared/onboarding/onboarding-state-types'

export type OnboardingGate = ReturnType<typeof useOnboardingAndFeatureTips>

export function useOnboardingAndFeatureTips() {
  const [onboarding, setOnboarding] = useState<OnboardingState | null>(null)
  const [chatUiHereCornerCardOpen, setChatUiHereCornerCardOpen] = useState(false)
  return useMemo(
    () => ({
      applyStartupOnboardingState: setOnboarding,
      onboarding,
      setOnboarding,
      shouldRender: false,
      chatUiHereCornerCardOpen,
      setChatUiHereCornerCardOpen
    }),
    [onboarding, chatUiHereCornerCardOpen]
  )
}
