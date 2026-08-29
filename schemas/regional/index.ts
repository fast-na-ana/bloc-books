import { SchemaStub } from 'schemas/types';

/**
 * Region-specific schemas are not used: this build targets a single local
 * business with no regional tax reporting.
 */
export default {} as Record<string, SchemaStub[]>;
