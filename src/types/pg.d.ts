declare module "pg" {
  export class Client {
    constructor(config: {
      host: string;
      port: number;
      user: string;
      password: string;
      database: string;
      ssl?: false | { rejectUnauthorized: boolean };
    });
    connect(): Promise<void>;
    query(sql: string, params?: unknown[]): Promise<{ rowCount: number | null }>;
    end(): Promise<void>;
  }
}
