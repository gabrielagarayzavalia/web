CREATE TABLE IF NOT EXISTS "Region" (
    "RegionID" INTEGER NOT NULL,
    "RegionDescription" CHAR(50) NOT NULL,
    CONSTRAINT "PK_Region" PRIMARY KEY ("RegionID")
);

CREATE TABLE IF NOT EXISTS "Territories" (
    "TerritoryID" VARCHAR(20) NOT NULL,
    "TerritoryDescription" CHAR(50) NOT NULL,
    "RegionID" INTEGER NOT NULL,
    CONSTRAINT "PK_Territories" PRIMARY KEY ("TerritoryID"),
    CONSTRAINT "FK_Territories_Region" FOREIGN KEY ("RegionID") REFERENCES "Region" ("RegionID")
);

CREATE TABLE IF NOT EXISTS "EmployeeTerritories" (
    "EmployeeID" INTEGER NOT NULL,
    "TerritoryID" VARCHAR(20) NOT NULL,
    CONSTRAINT "PK_EmployeeTerritories" PRIMARY KEY ("EmployeeID", "TerritoryID"),
    CONSTRAINT "FK_EmployeeTerritories_Employees" FOREIGN KEY ("EmployeeID") REFERENCES "Employees" ("EmployeeID"),
    CONSTRAINT "FK_EmployeeTerritories_Territories" FOREIGN KEY ("TerritoryID") REFERENCES "Territories" ("TerritoryID")
);

