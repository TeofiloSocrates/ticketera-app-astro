<?php
//acceso a las ordenes para astro
echo "<pre>";
var_dump( $GLOBALS['wp_post_types']['ticket_order']->cap );
echo "</pre>";