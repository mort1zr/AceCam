# Corrección del control de reglas de GitHub

Fecha: 1 de diciembre de 2026.

## Diagnóstico del registro compartido

El trabajo «Web: reglas de Firestore y Storage» falló en el control de cobertura, después de que las 473 pruebas de la matriz pasaran. No falló por un rechazo inesperado de permisos.

El control informó seis reglas nuevas sin evaluar: lectura individual, listado y creación de legalAcceptances; lectura, creación y actualización de privacyRequests. Los casos funcionales de Administración estaban en otra suite, pero el flujo mide la cobertura inmediatamente después de accessMatrix.rules.test.js y antes de ejecutar esa suite.

Los mensajes PERMISSION_DENIED de los casos marcados como «denegado» son esperados. La causa concreta que termina el trabajo es «allow … no se evalúa en ninguna prueba de reglas».

## Cambio

Se amplía la matriz por rol y sus operaciones de prueba para cubrir las constancias legales y las solicitudes de privacidad. También se incluyen lecturas de historial, lectura y creación de comentarios y lectura y escritura del resumen de sincronización de Reclutamiento. Se regenera la tabla de permisos en PCIT-67-seguridad-de-datos.md.

No se modifican las reglas de producción ni se omite o debilita la puerta de cobertura. Los casos funcionales originales de Administración se mantienen.

## Publicación

El arreglo está separado del commit de funcionalidad de Reclutamiento para facilitar la revisión. Hasta publicar los commits y obtener una nueva ejecución correcta en GitHub, no debe darse por realizado el despliegue. Los trabajos que figuran como Skipped no se ejecutaron en esa corrida; corregir la cobertura permite que el flujo continúe sujeto a sus condiciones y demás verificaciones.

## Validación local de la corrección

- 569 pruebas de la matriz correctas.
- Cobertura: 67 reglas allow probadas, 11 cerradas, 0 sin pruebas y 0 sin condición.
- 14 pruebas del generador de la tabla y del verificador de cobertura correctas.
- Comando completo npm run test:rules: correcto (569 pruebas de matriz y 228 pruebas restantes, 797 en total; código de salida 0).
- La confirmación definitiva del despliegue sigue pendiente de publicar y revisar la nueva ejecución en GitHub.
