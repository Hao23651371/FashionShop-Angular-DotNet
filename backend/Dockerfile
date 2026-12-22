FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY src/FashionShop.Api/FashionShop.Api.csproj src/FashionShop.Api/
COPY src/FashionShop.Application/FashionShop.Application.csproj src/FashionShop.Application/
COPY src/FashionShop.Domain/FashionShop.Domain.csproj src/FashionShop.Domain/
COPY src/FashionShop.Infrastructure/FashionShop.Infrastructure.csproj src/FashionShop.Infrastructure/
RUN dotnet restore src/FashionShop.Api/FashionShop.Api.csproj

COPY src/ src/
RUN dotnet publish src/FashionShop.Api/FashionShop.Api.csproj -c Release --no-restore -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
# Font tương thích Arial để xuất báo cáo PDF tiếng Việt trên Linux.
RUN apt-get update \
    && apt-get install -y --no-install-recommends fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_HTTP_PORTS=10000
EXPOSE 10000
COPY --from=build /app/publish .
USER $APP_UID
ENTRYPOINT ["dotnet", "FashionShop.Api.dll"]
