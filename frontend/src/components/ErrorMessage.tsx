/**
 * A server error shown above or below a form. The backend joins several problems with "; "
 * (e.g. schedule validation), so they're shown as a list when there's more than one.
 */
export function ErrorMessage({ message }: { message: string }) {
  const problems = message.split('; ').filter(Boolean);

  return (
    <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
      {problems.length > 1 ? (
        <ul className="list-disc space-y-1 pl-5">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : (
        message
      )}
    </div>
  );
}
