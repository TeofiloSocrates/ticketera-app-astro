<?php

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Verificación OTP de titulares RCU.
 * No utiliza ni modifica el JWT de invitado o las sesiones del personal.
 */
class RCU_Core_OTP {

    const OTP_TTL_MINUTES = 5;
    const SESSION_TTL_MINUTES = 30;
    const MAX_ATTEMPTS = 5;
    const RATE_WINDOW_MINUTES = 15;
    const MAX_REQUESTS_PER_DNI = 5;
    const MAX_REQUESTS_PER_IP = 15;

    public static function init() {
        add_action('rest_api_init', array(__CLASS__, 'register_routes'));
        add_filter('rest_pre_serve_request', array(__CLASS__, 'no_cache_headers'), 10, 4);
    }
    
    /**
     * Autoriza exclusivamente solicitudes procedentes del servidor Astro.
     */
    public static function authorize_internal_request() {
    
        if (
            !defined('RCU_INTERNAL_API_SECRET') ||
            !is_string(RCU_INTERNAL_API_SECRET) ||
            RCU_INTERNAL_API_SECRET === ''
        ) {
            return self::error(
                'rcu_internal_secret_missing',
                'La autenticación interna no está configurada.',
                503
            );
        }
    
        $provided = '';
    
        if (isset($_SERVER['HTTP_X_RCU_INTERNAL_KEY'])) {
            $provided = (string) wp_unslash(
                $_SERVER['HTTP_X_RCU_INTERNAL_KEY']
            );
        }
    
        if (
            $provided === '' ||
            !hash_equals(RCU_INTERNAL_API_SECRET, $provided)
        ) {
            return self::error(
                'rcu_internal_unauthorized',
                'No tienes autorización para utilizar este servicio.',
                403
            );
        }
    
        return true;
    }

    public static function no_cache_headers($served, $result, $request, $server) {
        if (strpos($request->get_route(), '/ticketera/v2/customer/otp/') === 0 || $request->get_route() === '/ticketera/v2/customer/profile') {
            header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
            header('Pragma: no-cache');
            header('Expires: 0');
        }
        return $served;
    }

    public static function register_routes() {
        register_rest_route('ticketera/v2', '/customer/otp/request', array(
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => array(__CLASS__, 'request_code'),
            'permission_callback' => array(
                __CLASS__,
                'authorize_internal_request'
            ),
            'args' => array(
                'dni' => array(
                    'required' => true,
                    'validate_callback' => array(__CLASS__, 'validate_dni'),
                    'sanitize_callback' => 'sanitize_text_field',
                ),
                'purpose' => array(
                    'required' => true,
                    'validate_callback' => array(__CLASS__, 'validate_purpose'),
                    'sanitize_callback' => 'sanitize_key',
                ),
            ),
        ));

        register_rest_route('ticketera/v2', '/customer/otp/verify', array(
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => array(__CLASS__, 'verify_code'),
            'permission_callback' => array(
                __CLASS__,
                'authorize_internal_request'
            ),
            'args' => array(
                'challenge_id' => array(
                    'required' => true,
                    'sanitize_callback' => 'absint',
                    'validate_callback' => function ($value) {
                        return absint($value) > 0;
                    },
                ),
                'code' => array(
                    'required' => true,
                    'sanitize_callback' => 'sanitize_text_field',
                    'validate_callback' => function ($value) {
                        return is_string($value) && preg_match('/^[0-9]{6}$/', $value);
                    },
                ),
            ),
        ));

        register_rest_route('ticketera/v2', '/customer/profile', array(
            'methods' => WP_REST_Server::READABLE,
            'callback' => array(__CLASS__, 'get_customer_profile'),
            'permission_callback' => array(
                __CLASS__,
                'authorize_internal_request'
            ),
        ));
    }

    public static function validate_dni($value) {
        return is_string($value) && preg_match('/^[0-9]{8}$/', $value);
    }

    public static function validate_purpose($value) {
        return in_array($value, array('create_order', 'tracking'), true);
    }

    private static function error($code, $message, $status) {
        return new WP_Error($code, $message, array('status' => $status));
    }

    private static function now_mysql() {
        return current_time('mysql');
    }

    private static function hash_value($value) {
        return hash_hmac('sha256', (string) $value, wp_salt('auth'));
    }

    private static function request_ip_hash() {
        // No se almacena la IP original.
        $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown';
        return self::hash_value($ip);
    }

    private static function find_dni_record($dni) {
        global $wpdb;
        $table = RCU_Core_DB::table('dni_test');
        return $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE dni = %s LIMIT 1", $dni),
            ARRAY_A
        );
    }

    /**
     * Valida una sesión OTP y exige un alcance explícito.
     *
     * @param string $token Token de sesión del cliente.
     * @param string $required_scope create_order o tracking.
     * @return array|WP_Error
     */
    public static function validate_session($token, $required_scope = null) {
        global $wpdb;
    
        if (
            !in_array(
                $required_scope,
                array('create_order', 'tracking'),
                true
            )
        ) {
            return self::error(
                'rcu_customer_session_scope_required',
                'Debe especificarse un alcance válido para la sesión.',
                400
            );
        }
    
        if (
            !is_string($token) ||
            strlen($token) !== 64 ||
            !ctype_xdigit($token)
        ) {
            return self::error(
                'rcu_customer_session_invalid',
                'La sesión del cliente no es válida.',
                401
            );
        }
    
        $table = RCU_Core_DB::table('customer_sessions');
        $token_hash = self::hash_value($token);
    
        $session = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT *
                 FROM {$table}
                 WHERE token_hash = %s
                 AND revoked_at IS NULL
                 LIMIT 1",
                $token_hash
            ),
            ARRAY_A
        );
    
        if (!$session) {
            return self::error(
                'rcu_customer_session_invalid',
                'La sesión del cliente no es válida.',
                401
            );
        }
    
        // Ambas fechas están almacenadas en el horario configurado en WordPress.
        if (
            empty($session['expires_at']) ||
            $session['expires_at'] <= self::now_mysql()
        ) {
            return self::error(
                'rcu_customer_session_expired',
                'La sesión del cliente ha vencido. Verifica nuevamente tu DNI.',
                401
            );
        }
    
        if ($session['scope'] !== $required_scope) {
            return self::error(
                'rcu_customer_session_scope',
                'La sesión no permite realizar esta operación.',
                403
            );
        }
    
        $wpdb->update(
            $table,
            array(
                'last_used_at' => self::now_mysql()
            ),
            array(
                'id' => (int) $session['id']
            ),
            array('%s'),
            array('%d')
        );
    
        return $session;
    }

    /**
     * Siempre devuelve un mensaje genérico para no revelar si el DNI existe.
     */
    public static function request_code($request) {
        global $wpdb;

        $dni = (string) $request->get_param('dni');
        $purpose = (string) $request->get_param('purpose');
        $challenge_table = RCU_Core_DB::table('otp_challenges');
        $session_table = RCU_Core_DB::table('customer_sessions');

        // Limpieza acotada de desafíos y sesiones antiguos.
        $cleanup_before = date('Y-m-d H:i:s', current_time('timestamp') - DAY_IN_SECONDS);
        $wpdb->query($wpdb->prepare(
            "DELETE FROM {$challenge_table} WHERE created_at < %s",
            $cleanup_before
        ));
        $session_cleanup_before = date('Y-m-d H:i:s', current_time('timestamp') - (30 * DAY_IN_SECONDS));
        $wpdb->query($wpdb->prepare(
            "DELETE FROM {$session_table} WHERE expires_at < %s OR revoked_at < %s",
            $session_cleanup_before,
            $session_cleanup_before
        ));

        $ip_hash = self::request_ip_hash();
        $since = date('Y-m-d H:i:s', current_time('timestamp') - (self::RATE_WINDOW_MINUTES * MINUTE_IN_SECONDS));

        $dni_requests = (int) $wpdb->get_var($wpdb->prepare(
            "SELECT COUNT(*) FROM {$challenge_table} WHERE dni = %s AND created_at >= %s",
            $dni,
            $since
        ));
        $ip_requests = (int) $wpdb->get_var($wpdb->prepare(
            "SELECT COUNT(*) FROM {$challenge_table} WHERE request_ip_hash = %s AND created_at >= %s",
            $ip_hash,
            $since
        ));

        if ($dni_requests >= self::MAX_REQUESTS_PER_DNI || $ip_requests >= self::MAX_REQUESTS_PER_IP) {
            return self::error('rcu_otp_rate_limited', 'Has realizado demasiadas solicitudes. Inténtalo más tarde.', 429);
        }

        $record = self::find_dni_record($dni);
        $code = (string) random_int(100000, 999999);
        $challenge_hash = self::hash_value($code . '|' . $dni . '|' . $purpose);
        $created_at = self::now_mysql();
        $expires_at = wp_date(
            'Y-m-d H:i:s',
            time() + (self::OTP_TTL_MINUTES * MINUTE_IN_SECONDS)
        );

        $inserted = $wpdb->insert(
            $challenge_table,
            array(
                'dni' => $dni,
                'purpose' => $purpose,
                'code_hash' => $challenge_hash,
                'expires_at' => $expires_at,
                'attempts' => 0,
                'max_attempts' => self::MAX_ATTEMPTS,
                'request_ip_hash' => $ip_hash,
                'created_at' => $created_at,
            ),
            array('%s', '%s', '%s', '%s', '%d', '%d', '%s', '%s')
        );

        if (!$inserted) {
            return self::error('rcu_otp_request_failed', 'No se pudo procesar la solicitud. Inténtalo nuevamente.', 500);
        }

        $challenge_id = (int) $wpdb->insert_id;

        // Para DNI inexistente o sin correo se crea un desafío señuelo, sin enviar correo.
        if ($record && !empty($record['email']) && is_email($record['email'])) {
            $subject = 'Código de verificación - Sistema de Tickets RCU';
            $message = "Tu código de verificación es: {$code}\n\n" .
                'Este código vence en ' . self::OTP_TTL_MINUTES . " minutos y solo puede utilizarse una vez.\n" .
                'Si no solicitaste este código, puedes ignorar este mensaje.';
            $headers = array('Content-Type: text/plain; charset=UTF-8');

            if (!wp_mail($record['email'], $subject, $message, $headers)) {
                // No informar si el correo existe. Invalidar el desafío cuyo correo no pudo enviarse.
                $wpdb->update(
                    $challenge_table,
                    array('consumed_at' => $created_at),
                    array('id' => $challenge_id),
                    array('%s'),
                    array('%d')
                );
            }
        }

        return new WP_REST_Response(array(
            'success' => true,
            'challenge_id' => $challenge_id,
            'message' => 'Si los datos están registrados, recibirás un código de verificación en el correo asociado al DNI.',
            'expires_in' => self::OTP_TTL_MINUTES * 60,
        ), 200);
    }

    public static function verify_code($request) {
        global $wpdb;

        $challenge_id = absint($request->get_param('challenge_id'));
        $code = (string) $request->get_param('code');
        $table = RCU_Core_DB::table('otp_challenges');
        $session_table = RCU_Core_DB::table('customer_sessions');

        $challenge = $wpdb->get_row($wpdb->prepare(
            "SELECT * FROM {$table} WHERE id = %d LIMIT 1",
            $challenge_id
        ), ARRAY_A);

        $invalid = self::error('rcu_otp_invalid', 'El código no es válido o ha vencido. Solicita uno nuevo.', 400);

        if (!$challenge || !empty($challenge['consumed_at'])) {
            return $invalid;
        }

        if ($challenge['expires_at'] <= self::now_mysql()) {
            return $invalid;
        }

        if ((int) $challenge['attempts'] >= (int) $challenge['max_attempts']) {
            return $invalid;
        }

        // Cada intento se consume antes de comprobar el código para limitar intentos concurrentes.
        $updated = $wpdb->query($wpdb->prepare(
            "UPDATE {$table} SET attempts = attempts + 1 WHERE id = %d AND consumed_at IS NULL AND attempts < max_attempts",
            $challenge_id
        ));

        if ($updated !== 1) {
            return $invalid;
        }

        $expected_hash = self::hash_value($code . '|' . $challenge['dni'] . '|' . $challenge['purpose']);
        if (!hash_equals((string) $challenge['code_hash'], $expected_hash)) {
            return $invalid;
        }

        // Marcar como consumido de forma condicional: un OTP solo puede crear una sesión.
        $consumed = $wpdb->query($wpdb->prepare(
            "UPDATE {$table} SET consumed_at = %s WHERE id = %d AND consumed_at IS NULL",
            self::now_mysql(),
            $challenge_id
        ));

        if ($consumed !== 1) {
            return $invalid;
        }

        $session_token = bin2hex(random_bytes(32));
        $token_hash = self::hash_value($session_token);
        $now = self::now_mysql();
        $expires_at = wp_date(
            'Y-m-d H:i:s',
            time() + (self::SESSION_TTL_MINUTES * MINUTE_IN_SECONDS)
        );

        $created = $wpdb->insert(
            $session_table,
            array(
                'dni' => $challenge['dni'],
                'token_hash' => $token_hash,
                'scope' => $challenge['purpose'],
                'expires_at' => $expires_at,
                'created_at' => $now,
            ),
            array('%s', '%s', '%s', '%s', '%s')
        );

        if (!$created) {
            return self::error('rcu_otp_session_failed', 'No se pudo crear la sesión verificada. Solicita un nuevo código.', 500);
        }

        $response = array(
            'success' => true,
            'session_token' => $session_token,
            'scope' => $challenge['purpose'],
            'expires_in' => self::SESSION_TTL_MINUTES * 60,
        );

        if ($challenge['purpose'] === 'create_order') {
            $record = self::find_dni_record($challenge['dni']);
            if (!$record) {
                return self::error('rcu_otp_record_missing', 'No se encontraron los datos asociados. Solicita un nuevo código.', 404);
            }

            // No devolver el DNI ni datos internos de la tabla.
            $response['customer'] = array(
                'first_name' => (string) $record['first_name'],
                'last_name' => (string) $record['last_name'],
                'email' => (string) $record['email'],
                'phone' => (string) $record['phone'],
                'job_title' => (string) $record['job_title'],
                'user_function' => (string) $record['user_function'],
                'school' => (string) $record['school'],
                'office' => (string) $record['office'],
                'dependency' => (string) $record['dependency'],
            );
        }

        return new WP_REST_Response($response, 200);
    }

    /**
     * Recupera los datos institucionales del cliente autenticado.
     *
     * Requiere:
     * - Autenticación interna de Astro.
     * - Sesión OTP con alcance create_order.
     *
     * El DNI siempre se obtiene de la sesión validada.
     */
    public static function get_customer_profile($request) {

        $customer_token = $request->get_header(
            'X-RCU-Customer-Session'
        );

        $session = self::validate_session(
            $customer_token,
            'create_order'
        );

        if (is_wp_error($session)) {
            return $session;
        }

        $dni = isset($session['dni'])
            ? (string) $session['dni']
            : '';

        if (!self::validate_dni($dni)) {
            return self::error(
                'rcu_customer_dni_invalid',
                'No se pudo validar la identidad del cliente.',
                401
            );
        }

        $record = self::find_dni_record($dni);

        if (!$record) {
            return self::error(
                'rcu_customer_record_missing',
                'No se encontraron los datos institucionales.',
                404
            );
        }

        $customer = array(
            'first_name' => (string) $record['first_name'],
            'last_name' => (string) $record['last_name'],
            'email' => (string) $record['email'],
            'phone' => (string) $record['phone'],
            'job_title' => (string) $record['job_title'],
            'user_function' => (string) $record['user_function'],
            'school' => (string) $record['school'],
            'office' => (string) $record['office'],
            'dependency' => (string) $record['dependency'],
        );

        $response = new WP_REST_Response(
            array(
                'success' => true,
                'customer' => $customer,
            ),
            200
        );

        $response->header(
            'Cache-Control',
            'private, no-store, no-cache, must-revalidate, max-age=0'
        );

        $response->header('Pragma', 'no-cache');

        return $response;
    }
}