/** 使用者輸入錯誤，API 回 400。 */
export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}
