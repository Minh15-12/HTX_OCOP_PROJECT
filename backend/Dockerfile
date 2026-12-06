FROM php:8.3-fpm-alpine

# Install system dependencies + Nginx for production FastCGI serving
RUN apk add --no-cache \
    linux-headers \
    build-base \
    freetype-dev \
    libjpeg-turbo-dev \
    libpng-dev \
    libwebp-dev \
    libxpm-dev \
    libzip-dev \
    zip \
    unzip \
    git \
    curl \
    nginx \
    oniguruma-dev \
    postgresql-dev

# Install PHP extensions
RUN docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install pdo pdo_pgsql mbstring exif pcntl bcmath gd zip

# Install Redis extension
RUN apk add --no-cache --virtual .build-deps $PHPIZE_DEPS linux-headers \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apk del .build-deps

# Get latest Composer
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

# Set working directory
WORKDIR /var/www/html

# Copy application files
COPY . .

# Install PHP dependencies
RUN composer install --optimize-autoloader --no-dev

# Configure PHP-FPM + Nginx on :8000 and clean permissions
COPY docker/nginx/backend-http.conf /etc/nginx/http.d/default.conf
COPY docker/start-backend.sh /usr/local/bin/start-backend.sh
RUN sed -i 's/\r$//' /usr/local/bin/start-backend.sh \
    && chmod +x /usr/local/bin/start-backend.sh \
    && mkdir -p /run/nginx \
    && chown -R www-data:www-data /var/www/html/storage /var/www/html/bootstrap/cache

CMD ["/usr/local/bin/start-backend.sh"]
EXPOSE 8000 9000
