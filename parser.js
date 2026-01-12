/**
 * Schema Parser
 * Converts text descriptions into structured schema objects
 */

class SchemaParser {
    constructor() {
        this.tables = [];
        this.relationships = [];
    }

    /**
     * Parse the input text and extract schema information
     * @param {string} input - The text input describing the schema
     * @returns {Object} - Parsed schema with tables and relationships
     */
    parse(input) {
        this.tables = [];
        this.relationships = [];

        const lines = input.split('\n').map(line => line.trim()).filter(line => line);

        // Try structured syntax first
        if (this.hasStructuredSyntax(input)) {
            this.parseStructuredSyntax(lines);
        } else {
            // Fall back to natural language parsing
            this.parseNaturalLanguage(input);
        }

        return {
            tables: this.tables,
            relationships: this.relationships
        };
    }

    /**
     * Check if input uses structured syntax (Table keyword)
     */
    hasStructuredSyntax(input) {
        return /\b(table|entity|create\s+table)\s+\w+/i.test(input);
    }

    /**
     * Parse structured syntax like:
     * Table Users
     *   id: integer, primary key
     *   name: string
     */
    parseStructuredSyntax(lines) {
        let currentTable = null;

        for (const line of lines) {
            // Match table definition
            const tableMatch = line.match(/^(?:table|entity|create\s+table)\s+(\w+)/i);
            if (tableMatch) {
                if (currentTable) {
                    this.tables.push(currentTable);
                }
                currentTable = {
                    name: tableMatch[1],
                    columns: []
                };
                continue;
            }

            // Match column definition
            if (currentTable && (line.startsWith('-') || line.includes(':'))) {
                const column = this.parseColumn(line);
                if (column) {
                    currentTable.columns.push(column);

                    // Check for foreign key relationship
                    if (column.foreignKey) {
                        this.relationships.push({
                            from: currentTable.name,
                            fromColumn: column.name,
                            to: column.foreignKey.table,
                            toColumn: column.foreignKey.column,
                            type: column.foreignKey.type || 'many-to-one'
                        });
                    }
                }
            }
        }

        // Don't forget the last table
        if (currentTable) {
            this.tables.push(currentTable);
        }
    }

    /**
     * Parse a single column definition
     */
    parseColumn(line) {
        // Remove leading dash or spaces
        line = line.replace(/^[-\s]+/, '');

        // Match column name and properties
        const match = line.match(/^(\w+)\s*:\s*(.+)$/);
        if (!match) {
            // Try simple format: column_name type
            const simpleMatch = line.match(/^(\w+)\s+(\w+)(.*)$/);
            if (simpleMatch) {
                return this.buildColumn(simpleMatch[1], simpleMatch[2] + (simpleMatch[3] || ''));
            }
            return null;
        }

        return this.buildColumn(match[1], match[2]);
    }

    /**
     * Build column object from name and properties string
     */
    buildColumn(name, propsString) {
        const props = propsString.split(',').map(p => p.trim().toLowerCase());

        const column = {
            name: name,
            type: this.normalizeType(props[0] || 'string'),
            primaryKey: props.some(p => p.includes('primary') || p === 'pk'),
            unique: props.some(p => p.includes('unique')),
            nullable: !props.some(p => p.includes('not null') || p.includes('required')),
            foreignKey: null
        };

        // Check for foreign key (support both -> and → arrows)
        const fkProp = props.find(p => p.includes('foreign') || p.includes('->') || p.includes('→') || p.includes('references'));
        if (fkProp) {
            const fkMatch = propsString.match(/(?:->|→|references?)\s*(\w+)\.(\w+)/i);
            if (fkMatch) {
                column.foreignKey = {
                    table: fkMatch[1],
                    column: fkMatch[2],
                    type: 'many-to-one'
                };
            } else {
                // Try just table name
                const tableMatch = propsString.match(/(?:->|→|references?)\s*(\w+)/i);
                if (tableMatch) {
                    column.foreignKey = {
                        table: tableMatch[1],
                        column: 'id',
                        type: 'many-to-one'
                    };
                }
            }
        }

        return column;
    }

    /**
     * Normalize data type names
     */
    normalizeType(type) {
        const typeMap = {
            'int': 'INTEGER',
            'integer': 'INTEGER',
            'bigint': 'BIGINT',
            'smallint': 'SMALLINT',
            'string': 'VARCHAR',
            'varchar': 'VARCHAR',
            'text': 'TEXT',
            'char': 'CHAR',
            'bool': 'BOOLEAN',
            'boolean': 'BOOLEAN',
            'date': 'DATE',
            'datetime': 'DATETIME',
            'timestamp': 'TIMESTAMP',
            'time': 'TIME',
            'float': 'FLOAT',
            'double': 'DOUBLE',
            'decimal': 'DECIMAL',
            'number': 'NUMERIC',
            'numeric': 'NUMERIC',
            'blob': 'BLOB',
            'binary': 'BINARY',
            'json': 'JSON',
            'uuid': 'UUID'
        };

        const normalized = type.toLowerCase().split(/[\s(]/)[0];
        return typeMap[normalized] || type.toUpperCase();
    }

    /**
     * Parse natural language descriptions
     */
    parseNaturalLanguage(input) {
        const sentences = input.split(/[.;]\s*/).filter(s => s.trim());

        for (const sentence of sentences) {
            this.parseNaturalSentence(sentence.toLowerCase());
        }

        // Infer relationships from column names
        this.inferRelationships();
    }

    /**
     * Parse a single natural language sentence
     */
    parseNaturalSentence(sentence) {
        // Match "create/make/add a/an X table with Y"
        const createMatch = sentence.match(
            /(?:create|make|add|define)\s+(?:a\s+)?(?:an\s+)?(\w+)\s+table\s+(?:with\s+)?(.+)/i
        );

        if (createMatch) {
            const tableName = this.toTitleCase(createMatch[1]);
            const columnsText = createMatch[2];

            const table = {
                name: tableName,
                columns: this.parseNaturalColumns(columnsText)
            };

            this.tables.push(table);
            return;
        }

        // Match "X table has/contains Y"
        const hasMatch = sentence.match(
            /(\w+)\s+table\s+(?:has|contains|includes)\s+(.+)/i
        );

        if (hasMatch) {
            const tableName = this.toTitleCase(hasMatch[1]);
            const columnsText = hasMatch[2];

            const table = {
                name: tableName,
                columns: this.parseNaturalColumns(columnsText)
            };

            this.tables.push(table);
            return;
        }

        // Match "table X: Y"
        const tableColonMatch = sentence.match(/table\s+(\w+)\s*:\s*(.+)/i);
        if (tableColonMatch) {
            const tableName = this.toTitleCase(tableColonMatch[1]);
            const columnsText = tableColonMatch[2];

            const table = {
                name: tableName,
                columns: this.parseNaturalColumns(columnsText)
            };

            this.tables.push(table);
        }
    }

    /**
     * Parse columns from natural language
     */
    parseNaturalColumns(text) {
        const columns = [];

        // Split by commas, "and", or semicolons
        const parts = text.split(/,\s*|\s+and\s+|;\s*/).filter(p => p.trim());

        for (const part of parts) {
            const column = this.parseNaturalColumn(part.trim());
            if (column) {
                columns.push(column);
            }
        }

        // Always add an id column if not present
        if (!columns.some(c => c.name === 'id')) {
            columns.unshift({
                name: 'id',
                type: 'INTEGER',
                primaryKey: true,
                unique: true,
                nullable: false,
                foreignKey: null
            });
        }

        return columns;
    }

    /**
     * Parse a single column from natural language
     */
    parseNaturalColumn(text) {
        // Skip empty or very short
        if (!text || text.length < 2) return null;

        // Check for reference/link patterns
        const refMatch = text.match(/(?:reference|link|belongs)\s+(?:to\s+)?(\w+)/i);
        if (refMatch) {
            const targetTable = this.toTitleCase(refMatch[1]);
            return {
                name: targetTable.toLowerCase() + '_id',
                type: 'INTEGER',
                primaryKey: false,
                unique: false,
                nullable: true,
                foreignKey: {
                    table: targetTable,
                    column: 'id',
                    type: 'many-to-one'
                }
            };
        }

        // Check for timestamps pattern
        if (text.includes('timestamp') || text.includes('created') || text.includes('updated')) {
            const columns = [];
            if (text.includes('created') || text.includes('timestamp')) {
                return {
                    name: 'created_at',
                    type: 'DATETIME',
                    primaryKey: false,
                    unique: false,
                    nullable: false,
                    foreignKey: null
                };
            }
            if (text.includes('updated')) {
                return {
                    name: 'updated_at',
                    type: 'DATETIME',
                    primaryKey: false,
                    unique: false,
                    nullable: true,
                    foreignKey: null
                };
            }
        }

        // Extract column name (first word usually)
        const words = text.split(/\s+/);
        let name = words[0].replace(/[^a-zA-Z0-9_]/g, '');

        // Determine type from context
        let type = 'VARCHAR';
        const lowerText = text.toLowerCase();

        if (lowerText.includes('id') && !lowerText.includes('reference')) {
            type = 'INTEGER';
        } else if (lowerText.includes('email')) {
            type = 'VARCHAR';
        } else if (lowerText.includes('date') || lowerText.includes('time')) {
            type = 'DATETIME';
        } else if (lowerText.includes('price') || lowerText.includes('amount') || lowerText.includes('cost')) {
            type = 'DECIMAL';
        } else if (lowerText.includes('count') || lowerText.includes('number') || lowerText.includes('quantity')) {
            type = 'INTEGER';
        } else if (lowerText.includes('content') || lowerText.includes('description') || lowerText.includes('body')) {
            type = 'TEXT';
        } else if (lowerText.includes('active') || lowerText.includes('enabled') || lowerText.includes('is_')) {
            type = 'BOOLEAN';
        }

        const isPrimary = lowerText.includes('primary') || (name === 'id');
        const isUnique = lowerText.includes('unique') || lowerText.includes('email');

        return {
            name: name,
            type: type,
            primaryKey: isPrimary,
            unique: isUnique,
            nullable: !isPrimary,
            foreignKey: null
        };
    }

    /**
     * Infer relationships from column naming conventions
     */
    inferRelationships() {
        const tableNames = this.tables.map(t => t.name.toLowerCase());

        for (const table of this.tables) {
            for (const column of table.columns) {
                // Check if column ends with _id and matches a table name
                if (column.name.endsWith('_id') && !column.foreignKey) {
                    const potentialTable = column.name.slice(0, -3);
                    const matchingTable = this.tables.find(
                        t => t.name.toLowerCase() === potentialTable ||
                             t.name.toLowerCase() === potentialTable + 's' ||
                             t.name.toLowerCase() + 's' === potentialTable
                    );

                    if (matchingTable) {
                        column.foreignKey = {
                            table: matchingTable.name,
                            column: 'id',
                            type: 'many-to-one'
                        };

                        this.relationships.push({
                            from: table.name,
                            fromColumn: column.name,
                            to: matchingTable.name,
                            toColumn: 'id',
                            type: 'many-to-one'
                        });
                    }
                }
            }
        }
    }

    /**
     * Convert string to title case
     */
    toTitleCase(str) {
        return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SchemaParser;
}
