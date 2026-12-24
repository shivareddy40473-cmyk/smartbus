# SmartBus -- Product Requirements Document (PRD)

**Version:** 1.0\
**Date:** 23 December 2026\
**Product type:** Web application\
**Status:** Initial specification

## 1. Product Overview

SmartBus is a web application that helps passengers find buses, view
their latest reported locations on a map, inspect routes and stops, and
check estimated arrival times when sufficient data is available.
Authorized drivers can share their GPS location while tracking is
active. Administrators can manage buses, drivers, routes, and stops.

## 2. Problem Statement

Passengers often do not know the current location of a bus, whether it
is delayed, or when it may reach their stop. Printed schedules and
static route information do not show a bus's current position. This can
cause uncertainty and unnecessary waiting.

SmartBus addresses this problem by collecting location updates from an
authorized driver's phone or an installed GPS device and displaying the
latest available information to passengers.

## 3. Product Goals

-   Allow passengers to search for buses by bus number or route.
-   Display the latest available location of an active bus.
-   Show routes and bus stops.
-   Provide approximate arrival estimates when reliable data is
    available.
-   Allow authorized drivers to start and stop location sharing.
-   Allow administrators to manage buses, drivers, routes, and stops.

## 4. Target Users

### 4.1 Passengers

People who want to find a bus, view its route, and check its latest
reported location.

### 4.2 Drivers

Authorized drivers who share the location of their assigned bus while on
duty.

### 4.3 Administrators

Transport staff who maintain bus, driver, route, and stop information.

## 5. Product Scope

### 5.1 In Scope for the First Release

-   Passenger, driver, and administrator login.
-   Bus search.
-   Bus and route details.
-   Interactive map using OpenStreetMap and Leaflet.
-   Driver-controlled GPS sharing.
-   Live location updates through Firebase.
-   Last-updated timestamp and stale-location warning.
-   Basic management of buses, drivers, routes, and stops.

### 5.2 Future Enhancements

-   Push notifications for delays and service changes.
-   Improved ETA prediction.
-   Trip history and fleet reports.
-   Native Android application with background location support.
-   Integration with official public transport data feeds, where
    available.

### 5.3 Out of Scope for the First Release

-   Guaranteed arrival times.
-   Tracking buses without driver or operator authorization.
-   Automatic access to government transport systems.
-   Continuous browser tracking after the browser is closed.

## 6. Functional Requirements

  -----------------------------------------------------------------------
  ID                      Requirement             Priority
  ----------------------- ----------------------- -----------------------
  FR-01                   Users can sign in       High
                          securely.               

  FR-02                   Passengers can search   High
                          for buses by bus        
                          number.                 

  FR-03                   Passengers can view bus High
                          details and assigned    
                          route.                  

  FR-04                   Passengers can view the High
                          latest bus location on  
                          a map.                  

  FR-05                   Drivers can start and   High
                          stop location sharing.  

  FR-06                   The system records bus  High
                          ID, coordinates, and    
                          update time.            

  FR-07                   Passenger maps update   High
                          when a new location is  
                          received.               

  FR-08                   Administrators can add, High
                          edit, and deactivate    
                          buses.                  

  FR-09                   Administrators can      Medium
                          manage drivers and      
                          assignments.            

  FR-10                   Administrators can      Medium
                          manage routes and       
                          stops.                  

  FR-11                   The application         High
                          identifies old or       
                          unavailable location    
                          data.                   

  FR-12                   The application         Medium
                          provides an ETA when    
                          adequate data is        
                          available.              

  FR-13                   The system can show     Low
                          service notifications.  
  -----------------------------------------------------------------------

## 7. User Stories

-   As a passenger, I want to search for a bus so that I can find its
    route and latest location.
-   As a passenger, I want to see a bus on a map so that I can
    understand where it is.
-   As a passenger, I want to see when the location was last updated so
    that I can judge whether it is current.
-   As a driver, I want to start and stop tracking so that location
    sharing happens only when appropriate.
-   As an administrator, I want to assign buses to drivers and routes so
    that passenger information remains correct.

## 8. User Interface Requirements

### 8.1 Passenger Dashboard

-   Search field for bus number or route.
-   Interactive map.
-   Bus details panel.
-   Route and stop list.
-   Last location update time.
-   Approximate ETA, when available.

### 8.2 Driver Dashboard

-   Driver and assigned bus details.
-   Start Tracking and Stop Tracking controls.
-   Location permission status.
-   GPS status and last successful update.
-   Clear indication when tracking is active.

### 8.3 Admin Dashboard

-   Bus management.
-   Driver management.
-   Route and stop management.
-   Driver-to-bus assignments.
-   Active tracking overview.

## 9. Non-Functional Requirements

-   **Usability:** Interfaces should be simple and responsive on desktop
    and mobile.
-   **Performance:** Location updates should appear promptly under
    normal network conditions.
-   **Security:** Only authorized drivers may update assigned bus
    locations.
-   **Privacy:** Location sharing must be transparent and controlled by
    the driver/operator.
-   **Reliability:** The application should handle network interruptions
    and show the last update time.
-   **Scalability:** The design should support additional buses and
    users.
-   **Compatibility:** Support current versions of major browsers.
-   **Accessibility:** Controls should have clear labels, readable text,
    and keyboard support.

## 10. Success Criteria

The first release is acceptable when:

1.  A passenger can sign in and search for a registered bus.
2.  The application displays the bus route and stops.
3.  An authorized driver can start GPS sharing after granting
    permission.
4.  Valid location updates are stored with timestamps.
5.  The passenger map updates when new coordinates arrive.
6.  The application identifies stale or unavailable location data.
7.  Administrators can manage buses, drivers, and routes.
8.  Unauthorized users cannot submit restricted GPS updates.

## 11. Assumptions and Dependencies

-   Drivers have a compatible device with GPS and internet access.
-   Drivers or operators authorize location sharing.
-   Routes and stops are supplied by an administrator or a suitable data
    source.
-   Firebase and map services are configured before deployment.
-   Kaggle datasets may support historical analysis and testing but do
    not provide live GPS by themselves.

## 12. Risks and Constraints

-   GPS accuracy can vary by device and environment.
-   Mobile data interruptions can delay location updates.
-   Browser-based tracking may stop when the browser is closed or
    suspended.
-   ETA quality depends on route geometry, location freshness, and
    traffic data.
-   Map tile providers may have usage policies and rate limits.

## 13. Release Plan

  -----------------------------------------------------------------------
  Release                             Scope
  ----------------------------------- -----------------------------------
  MVP                                 Login, bus search, sample routes,
                                      map, driver-controlled GPS, live
                                      location display

  Release 1.1                         Admin management, stale-location
                                      warnings, improved validation

  Release 1.2                         Basic ETA and service notifications

  Future                              Native mobile app, trip history,
                                      analytics, official transit
                                      integrations
  -----------------------------------------------------------------------
