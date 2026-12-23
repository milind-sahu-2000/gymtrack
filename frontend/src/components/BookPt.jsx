import PlanForm from './PlanForm';

// Customer books Personal Training with one trainer for a month, or uses the free 2-day trial.
export default function BookPt({ trainer, trialAvailable, onBooked }) {
  return <PlanForm mode="customer" trainer={trainer} trialAvailable={trialAvailable} onBooked={onBooked} />;
}
