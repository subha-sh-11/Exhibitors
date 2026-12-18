/** Something the person using the app can put right. Its message is shown to them. */
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}
