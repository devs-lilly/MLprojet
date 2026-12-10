import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-[1280px] px-5 py-32 md:px-8">
      <h1 className="font-display text-5xl font-semibold">No signal on this page</h1>
      <p className="mt-4 max-w-md text-dim">The address doesn't match any page here. Head back to the overview or open the model bench.</p>
      <div className="mt-8 flex gap-4">
        <Link className="rounded-md bg-phosphor px-5 py-2.5 font-medium text-glass" to="/">Back to overview</Link>
        <Link className="rounded-md border border-line px-5 py-2.5 hover:border-phosphor" to="/try">Try the models</Link>
      </div>
    </section>
  );
}
