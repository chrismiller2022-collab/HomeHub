// A mistake in the request (not in the server): the API answers 400 with the message as written.
export class BadRequest extends Error {}
export function bad(message) { return new BadRequest(message); }
