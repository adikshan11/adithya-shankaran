import Floodgate from '../components/Floodgate';

export default function LabPage() {
  return (
    <section aria-labelledby="lab-heading" className="py-8">
      <h1 id="lab-heading" className="gate-title">Would you load this data?</h1>
      <Floodgate />
    </section>
  );
}
