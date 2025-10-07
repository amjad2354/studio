
export type SecurityRuleContext = {
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete' | 'write';
  requestResourceData?: any;
};

export class FirestorePermissionError extends Error {
  public context: SecurityRuleContext;
  public request: {
    auth?: {
      uid: string;
      token: any;
    };
    method: SecurityRuleContext['operation'];
    path: string;
    resource?: {
      data: any;
    };
  };

  constructor(context: SecurityRuleContext) {
    const message = `FirestoreError: Missing or insufficient permissions: The following request was denied by Firestore Security Rules:`;
    super(message);
    this.name = 'FirestorePermissionError';
    this.context = context;

    // Simulate the structure of a real Firestore error for the overlay
    this.request = {
      method: context.operation,
      path: `/databases/(default)/documents/${context.path}`,
    };
    if (context.requestResourceData) {
      this.request.resource = { data: context.requestResourceData };
    }
  }
}
