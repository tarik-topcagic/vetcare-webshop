using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VetCare.Api.Migrations
{
    /// <inheritdoc />
    public partial class ReplaceOldPriceWithSalePrice : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "OldPrice",
                table: "Products",
                newName: "SalePrice");

            migrationBuilder.Sql(
                "UPDATE \"Products\" SET \"Price\" = \"SalePrice\", \"SalePrice\" = \"Price\" WHERE \"SalePrice\" IS NOT NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                "UPDATE \"Products\" SET \"Price\" = \"SalePrice\", \"SalePrice\" = \"Price\" WHERE \"SalePrice\" IS NOT NULL;");

            migrationBuilder.RenameColumn(
                name: "SalePrice",
                table: "Products",
                newName: "OldPrice");
        }
    }
}
