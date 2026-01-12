/**
 * SQL Generator
 * Generates CREATE TABLE statements and INSERT statements with sample data
 */

class SQLGenerator {
    constructor() {
        // Sample data generators for different data types
        this.sampleData = {
            names: ['John Smith', 'Jane Doe', 'Bob Wilson', 'Alice Johnson', 'Charlie Brown'],
            emails: ['john@example.com', 'jane@example.com', 'bob@example.com', 'alice@example.com', 'charlie@example.com'],
            usernames: ['john_smith', 'jane_doe', 'bob_wilson', 'alice_j', 'charlie_b'],
            titles: ['Getting Started Guide', 'Best Practices', 'Advanced Techniques', 'Quick Tips', 'Deep Dive'],
            contents: [
                'This is sample content for the first entry.',
                'Here is some more example text for testing.',
                'Another piece of content to demonstrate the feature.',
                'Sample data helps visualize how the database works.',
                'Final example content for this demonstration.'
            ],
            tags: ['technology', 'tutorial', 'news', 'review', 'guide'],
            statuses: ['draft', 'published', 'archived', 'pending'],
            slugs: ['technology', 'tutorial', 'news', 'review', 'guide']
        };
    }

    /**
     * Generate complete SQL output (CREATE + INSERT)
     * @param {Object} schema - Parsed schema with tables and relationships
     * @param {string} dialect - SQL dialect ('mysql', 'postgresql', 'sqlite')
     * @returns {Object} - Object with createStatements and insertStatements
     */
    generate(schema, dialect = 'postgresql') {
        const createStatements = this.generateCreateStatements(schema, dialect);
        const insertStatements = this.generateInsertStatements(schema, dialect);

        return {
            createStatements,
            insertStatements,
            combined: createStatements + '\n\n-- Sample Data\n' + insertStatements
        };
    }

    /**
     * Generate CREATE TABLE statements
     */
    generateCreateStatements(schema, dialect) {
        const statements = [];

        // Add header comment
        statements.push('-- Database Schema');
        statements.push(`-- Generated on ${new Date().toISOString().split('T')[0]}`);
        statements.push(`-- Dialect: ${dialect.toUpperCase()}`);
        statements.push('');

        // Sort tables by dependencies (parent tables first)
        const sortedTables = this.sortTablesByDependency(schema.tables, schema.relationships);

        for (const table of sortedTables) {
            statements.push(this.generateCreateTable(table, schema.relationships, dialect));
            statements.push('');
        }

        return statements.join('\n');
    }

    /**
     * Generate a single CREATE TABLE statement
     */
    generateCreateTable(table, relationships, dialect) {
        const lines = [];
        const tableName = this.formatTableName(table.name, dialect);

        lines.push(`CREATE TABLE ${tableName} (`);

        const columnDefs = [];
        const constraints = [];

        for (const column of table.columns) {
            columnDefs.push('    ' + this.generateColumnDef(column, dialect));

            // Collect foreign key constraints
            if (column.foreignKey) {
                const fkName = `fk_${table.name.toLowerCase()}_${column.name}`;
                const refTable = this.formatTableName(column.foreignKey.table, dialect);
                const refColumn = this.formatColumnName(column.foreignKey.column, dialect);

                constraints.push(`    CONSTRAINT ${fkName} FOREIGN KEY (${this.formatColumnName(column.name, dialect)}) REFERENCES ${refTable}(${refColumn})`);
            }
        }

        // Add primary key constraint if multiple PKs or for clarity
        const pkColumns = table.columns.filter(c => c.primaryKey);
        if (pkColumns.length > 0) {
            const pkNames = pkColumns.map(c => this.formatColumnName(c.name, dialect)).join(', ');
            constraints.push(`    PRIMARY KEY (${pkNames})`);
        }

        // Combine columns and constraints
        const allDefs = [...columnDefs, ...constraints];
        lines.push(allDefs.join(',\n'));

        lines.push(');');

        return lines.join('\n');
    }

    /**
     * Generate column definition
     */
    generateColumnDef(column, dialect) {
        const parts = [];

        parts.push(this.formatColumnName(column.name, dialect));
        parts.push(this.mapDataType(column.type, dialect));

        if (!column.nullable && !column.primaryKey) {
            parts.push('NOT NULL');
        }

        if (column.unique && !column.primaryKey) {
            parts.push('UNIQUE');
        }

        // Auto-increment for primary keys
        if (column.primaryKey && column.type === 'INTEGER') {
            if (dialect === 'mysql') {
                parts.push('AUTO_INCREMENT');
            } else if (dialect === 'sqlite') {
                // SQLite uses AUTOINCREMENT with PRIMARY KEY
            }
            // PostgreSQL uses SERIAL type instead
        }

        return parts.join(' ');
    }

    /**
     * Map generic data types to dialect-specific types
     */
    mapDataType(type, dialect) {
        const typeMap = {
            postgresql: {
                'INTEGER': 'INTEGER',
                'BIGINT': 'BIGINT',
                'SMALLINT': 'SMALLINT',
                'VARCHAR': 'VARCHAR(255)',
                'TEXT': 'TEXT',
                'CHAR': 'CHAR(1)',
                'BOOLEAN': 'BOOLEAN',
                'DATE': 'DATE',
                'DATETIME': 'TIMESTAMP',
                'TIMESTAMP': 'TIMESTAMP',
                'TIME': 'TIME',
                'FLOAT': 'REAL',
                'DOUBLE': 'DOUBLE PRECISION',
                'DECIMAL': 'DECIMAL(10,2)',
                'NUMERIC': 'NUMERIC',
                'BLOB': 'BYTEA',
                'BINARY': 'BYTEA',
                'JSON': 'JSONB',
                'UUID': 'UUID'
            },
            mysql: {
                'INTEGER': 'INT',
                'BIGINT': 'BIGINT',
                'SMALLINT': 'SMALLINT',
                'VARCHAR': 'VARCHAR(255)',
                'TEXT': 'TEXT',
                'CHAR': 'CHAR(1)',
                'BOOLEAN': 'TINYINT(1)',
                'DATE': 'DATE',
                'DATETIME': 'DATETIME',
                'TIMESTAMP': 'TIMESTAMP',
                'TIME': 'TIME',
                'FLOAT': 'FLOAT',
                'DOUBLE': 'DOUBLE',
                'DECIMAL': 'DECIMAL(10,2)',
                'NUMERIC': 'NUMERIC',
                'BLOB': 'BLOB',
                'BINARY': 'BINARY',
                'JSON': 'JSON',
                'UUID': 'CHAR(36)'
            },
            sqlite: {
                'INTEGER': 'INTEGER',
                'BIGINT': 'INTEGER',
                'SMALLINT': 'INTEGER',
                'VARCHAR': 'TEXT',
                'TEXT': 'TEXT',
                'CHAR': 'TEXT',
                'BOOLEAN': 'INTEGER',
                'DATE': 'TEXT',
                'DATETIME': 'TEXT',
                'TIMESTAMP': 'TEXT',
                'TIME': 'TEXT',
                'FLOAT': 'REAL',
                'DOUBLE': 'REAL',
                'DECIMAL': 'REAL',
                'NUMERIC': 'NUMERIC',
                'BLOB': 'BLOB',
                'BINARY': 'BLOB',
                'JSON': 'TEXT',
                'UUID': 'TEXT'
            }
        };

        const dialectMap = typeMap[dialect] || typeMap.postgresql;
        return dialectMap[type] || type;
    }

    /**
     * Generate INSERT statements with sample data
     */
    generateInsertStatements(schema, dialect) {
        const statements = [];
        const generatedIds = new Map(); // Track generated IDs for foreign key references

        // Sort tables by dependencies
        const sortedTables = this.sortTablesByDependency(schema.tables, schema.relationships);

        for (const table of sortedTables) {
            const tableStatements = this.generateTableInserts(table, dialect, generatedIds);
            statements.push(...tableStatements);
            statements.push('');
        }

        return statements.join('\n');
    }

    /**
     * Generate INSERT statements for a single table
     */
    generateTableInserts(table, dialect, generatedIds) {
        const statements = [];
        const tableName = this.formatTableName(table.name, dialect);
        const rowCount = 5; // Generate 5 sample rows per table

        statements.push(`-- Sample data for ${table.name}`);

        // Track IDs for this table
        const tableIds = [];

        for (let i = 0; i < rowCount; i++) {
            const values = [];
            const columns = [];
            let currentId = i + 1;

            for (const column of table.columns) {
                // Skip auto-increment primary keys in some dialects
                if (column.primaryKey && column.type === 'INTEGER' && dialect === 'postgresql') {
                    continue;
                }

                columns.push(this.formatColumnName(column.name, dialect));
                const value = this.generateSampleValue(column, i, table.name, generatedIds);
                values.push(value);

                if (column.primaryKey && column.name === 'id') {
                    currentId = i + 1;
                }
            }

            tableIds.push(currentId);

            const columnsStr = columns.join(', ');
            const valuesStr = values.join(', ');

            statements.push(`INSERT INTO ${tableName} (${columnsStr}) VALUES (${valuesStr});`);
        }

        // Store generated IDs for foreign key references
        generatedIds.set(table.name, tableIds);

        return statements;
    }

    /**
     * Generate a sample value for a column
     */
    generateSampleValue(column, rowIndex, tableName, generatedIds) {
        const { name, type, foreignKey, primaryKey } = column;
        const nameLower = name.toLowerCase();

        // Handle foreign keys
        if (foreignKey) {
            const refIds = generatedIds.get(foreignKey.table);
            if (refIds && refIds.length > 0) {
                // Cycle through available IDs
                return refIds[rowIndex % refIds.length];
            }
            return rowIndex + 1;
        }

        // Handle primary keys
        if (primaryKey && nameLower === 'id') {
            return rowIndex + 1;
        }

        // Generate based on column name patterns
        if (nameLower.includes('email')) {
            return `'${this.sampleData.emails[rowIndex % this.sampleData.emails.length]}'`;
        }

        if (nameLower.includes('name') && !nameLower.includes('username')) {
            if (tableName.toLowerCase().includes('tag')) {
                return `'${this.sampleData.tags[rowIndex % this.sampleData.tags.length]}'`;
            }
            return `'${this.sampleData.names[rowIndex % this.sampleData.names.length]}'`;
        }

        if (nameLower.includes('username')) {
            return `'${this.sampleData.usernames[rowIndex % this.sampleData.usernames.length]}'`;
        }

        if (nameLower.includes('title')) {
            return `'${this.sampleData.titles[rowIndex % this.sampleData.titles.length]}'`;
        }

        if (nameLower.includes('content') || nameLower.includes('body') || nameLower.includes('description')) {
            return `'${this.sampleData.contents[rowIndex % this.sampleData.contents.length]}'`;
        }

        if (nameLower.includes('status')) {
            return `'${this.sampleData.statuses[rowIndex % this.sampleData.statuses.length]}'`;
        }

        if (nameLower.includes('slug')) {
            return `'${this.sampleData.slugs[rowIndex % this.sampleData.slugs.length]}'`;
        }

        if (nameLower.includes('password') || nameLower.includes('hash')) {
            return `'$2b$10$sample_hashed_password_${rowIndex}'`;
        }

        if (nameLower.includes('created') || nameLower.includes('updated') || nameLower.includes('date') || nameLower.includes('time')) {
            const date = new Date();
            date.setDate(date.getDate() - rowIndex);
            return `'${date.toISOString().slice(0, 19).replace('T', ' ')}'`;
        }

        // Generate based on data type
        switch (type) {
            case 'INTEGER':
            case 'BIGINT':
            case 'SMALLINT':
                return rowIndex + 1;

            case 'VARCHAR':
            case 'TEXT':
            case 'CHAR':
                return `'Sample ${name} ${rowIndex + 1}'`;

            case 'BOOLEAN':
                return rowIndex % 2 === 0 ? 'TRUE' : 'FALSE';

            case 'DATE':
            case 'DATETIME':
            case 'TIMESTAMP':
                const d = new Date();
                d.setDate(d.getDate() - rowIndex);
                return `'${d.toISOString().slice(0, 19).replace('T', ' ')}'`;

            case 'FLOAT':
            case 'DOUBLE':
            case 'DECIMAL':
            case 'NUMERIC':
                return (rowIndex + 1) * 10.99;

            case 'JSON':
                return `'{"key": "value${rowIndex + 1}"}'`;

            case 'UUID':
                return `'${this.generateUUID()}'`;

            default:
                return `'${name}_${rowIndex + 1}'`;
        }
    }

    /**
     * Generate a UUID
     */
    generateUUID() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
            const r = Math.random() * 16 | 0;
            const v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    }

    /**
     * Sort tables by dependency (parent tables first)
     */
    sortTablesByDependency(tables, relationships) {
        const dependsOn = new Map();
        tables.forEach(t => dependsOn.set(t.name, new Set()));

        for (const rel of relationships) {
            if (dependsOn.has(rel.from)) {
                dependsOn.get(rel.from).add(rel.to);
            }
        }

        const sorted = [];
        const visited = new Set();

        const visit = (tableName) => {
            if (visited.has(tableName)) return;
            visited.add(tableName);

            const deps = dependsOn.get(tableName) || new Set();
            for (const dep of deps) {
                visit(dep);
            }

            const table = tables.find(t => t.name === tableName);
            if (table) {
                sorted.push(table);
            }
        };

        for (const table of tables) {
            visit(table.name);
        }

        return sorted;
    }

    /**
     * Format table name for dialect
     */
    formatTableName(name, dialect) {
        if (dialect === 'postgresql') {
            return `"${name.toLowerCase()}"`;
        } else if (dialect === 'mysql') {
            return `\`${name.toLowerCase()}\``;
        }
        return name.toLowerCase();
    }

    /**
     * Format column name for dialect
     */
    formatColumnName(name, dialect) {
        if (dialect === 'postgresql') {
            return `"${name.toLowerCase()}"`;
        } else if (dialect === 'mysql') {
            return `\`${name.toLowerCase()}\``;
        }
        return name.toLowerCase();
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SQLGenerator;
}
