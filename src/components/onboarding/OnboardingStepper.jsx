/**
 * Horizontal step indicator for the onboarding wizard.
 * Shows completed, current, and future steps with connecting lines.
 *
 * @param {{ steps: string[], currentStep: number }} props
 *   - steps: Array of step labels
 *   - currentStep: 1-indexed current step number
 */
export default function OnboardingStepper({ steps, currentStep }) {
  return (
    <div className="flex items-start w-full px-2">
      {steps.map((label, index) => {
        const stepNumber = index + 1;
        const isCompleted = stepNumber < currentStep;
        const isCurrent = stepNumber === currentStep;

        return (
          <div key={stepNumber} className="flex items-start flex-1 last:flex-none">
            {/* Step circle + label */}
            <div className="flex flex-col items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${
                  isCompleted
                    ? 'bg-success text-white'
                    : isCurrent
                      ? 'bg-primary text-white'
                      : 'border-2 border-neutral-border text-neutral-muted'
                }`}
              >
                {isCompleted ? (
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={3}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                ) : (
                  stepNumber
                )}
              </div>
              <span className="text-xs text-neutral-muted mt-1 text-center w-16 leading-tight">
                {label}
              </span>
            </div>

            {/* Connecting line (not after last step) */}
            {stepNumber < steps.length && (
              <div
                className={`h-0.5 flex-1 mt-4 mx-1 ${
                  stepNumber < currentStep ? 'bg-success' : 'bg-neutral-border'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
